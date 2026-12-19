import type { Logger } from 'pino';

import { mapWithConcurrency } from './concurrency.js';
import { MANIFEST_CACHE_CONTROL, MANIFEST_CONTENT_TYPE } from './constants.js';
import type { Uploader } from './cos-uploader.js';
import { planUploadItems, type ManifestCodec } from './manifest.js';

const FAILED_SAMPLE_LIMIT = 10;

export interface UploadSummary {
  readonly listed: number;
  readonly planned: number;
  readonly uploaded: number;
  readonly skipped: number;
  readonly missing: number;
  /** 网络 / 5xx / COS 失败的数量，> 0 时 CLI 退出码 1；成功项已持久化，重跑只补这些 */
  readonly failed: number;
  readonly failedSamples: readonly string[];
  readonly bytes: number;
  readonly durationMs: number;
}

export interface IncrementalUploadOutcome extends UploadSummary {
  /** 本轮成功上传的对象键数（地图贴图多层条目含低层别名，可大于 uploaded） */
  readonly uploadedKeys: number;
}

export type ItemOutcome = 'uploaded' | 'missing';

export interface UploadProgress {
  /** 记录一个已上传对象键：写 manifest.uploaded，累加 uploadedKeys 与 bytes */
  uploadedKey(key: string, bytes: number): void;
  /** 记录一个缺失键：写 manifest.missing */
  missingKey(key: string): void;
}

export interface IncrementalUploadMessages {
  /** 计划生成日志（如「模型上传计划已生成」） */
  readonly plan: string;
  /** 写回 manifest 后的进度日志（如「模型上传进度（manifest 已写回）」） */
  readonly progress: string;
  /** 中途写回失败的告警（如「models-manifest 中途写回失败，稍后重试」） */
  readonly flushWarn: string;
  /** 单条失败告警（如「模型文件上传失败」） */
  readonly fail: string;
}

export interface IncrementalUploadOptions<D extends string, TItem> {
  readonly uploader: Uploader;
  readonly codec: ManifestCodec<D>;
  /** manifest 对象键（如 wowdb/models-manifest.json） */
  readonly manifestKey: string;
  /** 目录条目（每条处理一次）；keysOf 给出条目的对象键，用于跳过已完成项 */
  readonly items: readonly TItem[];
  readonly keysOf: (item: TItem) => readonly string[];
  readonly concurrency: number;
  readonly flushEvery: number;
  readonly force: boolean;
  readonly limit?: number | undefined;
  readonly log: Logger;
  readonly messages: IncrementalUploadMessages;
  /** 失败条目在 failedSamples 里的标签 */
  readonly failLabel: (item: TItem) => string;
  /** 失败告警日志附带的条目标识字段 */
  readonly failFields?: (item: TItem) => Record<string, unknown>;
  /** 处理单个条目：报告上传 / 缺失键并返回结果；抛错即计 failed */
  readonly process: (item: TItem, progress: UploadProgress) => Promise<ItemOutcome>;
}

export function uploadSummary(outcome: IncrementalUploadOutcome): UploadSummary {
  return {
    listed: outcome.listed,
    planned: outcome.planned,
    uploaded: outcome.uploaded,
    skipped: outcome.skipped,
    missing: outcome.missing,
    failed: outcome.failed,
    failedSamples: outcome.failedSamples,
    bytes: outcome.bytes,
    durationMs: outcome.durationMs,
  };
}

/**
 * 资产增量上传共用骨架：读 manifest → 生成计划 → 并发逐条处理 → 定期 + 收尾写回 manifest。
 * manifest 写入串行化（避免并发 worker 同时写同一对象），写失败时保留 manifestDirty 供下次 / 收尾重试，
 * 中途写回失败不中断本轮；收尾写回失败向上抛出，避免下一轮从头重传已成功的对象。
 */
export async function runIncrementalUpload<D extends string, TItem>(
  options: IncrementalUploadOptions<D, TItem>,
): Promise<IncrementalUploadOutcome> {
  const startedAt = Date.now();
  const { uploader, codec, items, keysOf, concurrency, flushEvery, force, limit, log, messages } =
    options;

  let manifest = codec.empty();
  if (!force) {
    const raw = await uploader.get(options.manifestKey);
    if (raw) manifest = codec.parse(raw.toString('utf8'));
  }

  const plan = planUploadItems(items, keysOf, codec.done(manifest), { force, limit });
  const skipped =
    items.length - planUploadItems(items, keysOf, codec.done(manifest), { force }).length;
  log.info(
    { listed: items.length, planned: plan.length, skipped, force, concurrency },
    messages.plan,
  );

  const pendingUploaded: string[] = [];
  const pendingMissing: string[] = [];
  const failed: string[] = [];
  let uploaded = 0;
  let uploadedKeys = 0;
  let missing = 0;
  let bytes = 0;
  let dirty = 0;
  let manifestDirty = false;
  let flushChain: Promise<void> = Promise.resolve();

  const flush = async (): Promise<void> => {
    if (pendingUploaded.length > 0 || pendingMissing.length > 0) {
      manifest = codec.apply(
        manifest,
        { uploaded: pendingUploaded, missing: pendingMissing },
        new Date().toISOString(),
      );
      pendingUploaded.length = 0;
      pendingMissing.length = 0;
      manifestDirty = true;
      dirty = 0;
    }
    if (!manifestDirty) return;
    await uploader.put(options.manifestKey, Buffer.from(codec.serialize(manifest)), {
      contentType: MANIFEST_CONTENT_TYPE,
      cacheControl: MANIFEST_CACHE_CONTROL,
    });
    manifestDirty = false;
    log.info({ uploaded, missing, failed: failed.length, total: plan.length }, messages.progress);
  };
  const flushInBackground = (): Promise<void> => {
    flushChain = flushChain.then(flush, flush);
    return flushChain;
  };

  await mapWithConcurrency(plan, concurrency, async (item) => {
    const progress: UploadProgress = {
      uploadedKey(key, length) {
        pendingUploaded.push(key);
        uploadedKeys += 1;
        bytes += length;
      },
      missingKey(key) {
        pendingMissing.push(key);
      },
    };
    try {
      const outcome = await options.process(item, progress);
      if (outcome === 'missing') missing += 1;
      else uploaded += 1;
    } catch (err) {
      failed.push(options.failLabel(item));
      log.warn({ err, ...options.failFields?.(item) }, messages.fail);
    }
    dirty += 1;
    if (dirty >= flushEvery) {
      // 中途写回失败不中断：成功项会在下一次 / 收尾写回时一并持久化
      await flushInBackground().catch((err: unknown) => {
        log.warn({ err }, messages.flushWarn);
      });
    }
  });

  // 收尾写回必须成功，否则下一轮会从头重传已成功的对象
  await flush();

  return {
    listed: items.length,
    planned: plan.length,
    uploaded,
    uploadedKeys,
    skipped,
    missing,
    failed: failed.length,
    failedSamples: failed.slice(0, FAILED_SAMPLE_LIMIT),
    bytes,
    durationMs: Date.now() - startedAt,
  };
}
