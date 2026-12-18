import type { Logger } from 'pino';

import { UnauthorizedError } from './acore-res-client.js';
import type { Uploader } from './cos-uploader.js';
import type { IconSource } from './icon-source.js';
import {
  applyResults,
  emptyManifest,
  parseManifest,
  planUpload,
  serializeManifest,
  type Manifest,
} from './manifest.js';

/** 图标内容不变（BLP 转 webp 由源端决定），允许浏览器与 CDN 长缓存；--force 重传后需 PurgeUrlsCache */
export const ICON_CONTENT_TYPE = 'image/webp';
export const ICON_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const MANIFEST_CONTENT_TYPE = 'application/json; charset=utf-8';
const MANIFEST_CACHE_CONTROL = 'no-cache';

const DEFAULT_CONCURRENCY = 8;
/** 每完成 N 个对象写回一次 manifest：进程被杀最多重传 N 个，不至于每 8 个写一次 */
const DEFAULT_FLUSH_EVERY = 500;
const FAILED_SAMPLE_LIMIT = 10;

export interface RunAssetsUploadOptions {
  readonly source: IconSource;
  readonly uploader: Uploader;
  /** 对象键前缀，如 wowdb → wowdb/icons/<name>.webp + wowdb/assets-manifest.json */
  readonly keyPrefix: string;
  readonly concurrency?: number;
  readonly force?: boolean;
  readonly limit?: number | undefined;
  readonly manifestFlushEvery?: number;
  readonly log: Logger;
}

export interface AssetsUploadSummary {
  /** 源端清单总数 */
  readonly listed: number;
  /** 本轮计划上传数 */
  readonly planned: number;
  readonly uploaded: number;
  /** 已在 manifest（icons / missing）而未计划的数量 */
  readonly skipped: number;
  /** 本轮源端 404 / 422 的数量 */
  readonly missing: number;
  /** 网络错误 / 5xx / COS 失败的数量，> 0 时 CLI 退出码 1；成功项已持久化，重跑只补这些 */
  readonly failed: number;
  readonly failedSamples: readonly string[];
  readonly bytes: number;
  readonly durationMs: number;
}

export function iconObjectKey(prefix: string, name: string): string {
  return `${prefix}/icons/${name}.webp`;
}

export function manifestObjectKey(prefix: string): string {
  return `${prefix}/assets-manifest.json`;
}

async function mapWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      // next < length 已保证下标存在
      const item = items[next]!;
      next += 1;
      await worker(item);
    }
  });
  await Promise.all(runners);
}

export async function runAssetsUpload(
  options: RunAssetsUploadOptions,
): Promise<AssetsUploadSummary> {
  const startedAt = Date.now();
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const force = options.force ?? false;
  const flushEvery = options.manifestFlushEvery ?? DEFAULT_FLUSH_EVERY;
  const manifestKey = manifestObjectKey(options.keyPrefix);
  const { source, uploader, log } = options;

  // 并发 401 只重登一次；登录失败原样抛出（整轮无法继续）
  let relogin: Promise<string> | null = null;
  const reloginOnce = (): Promise<string> => {
    relogin ??= source.login().finally(() => {
      relogin = null;
    });
    return relogin;
  };
  const withRelogin = async <T>(operation: () => Promise<T>): Promise<T> => {
    try {
      return await operation();
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) throw err;
      log.warn({ err }, '图标源拒绝令牌，重新登录后重试一次');
      await reloginOnce();
      return operation();
    }
  };

  await source.login();
  const names = await withRelogin(() => source.listIcons());

  let manifest: Manifest = emptyManifest();
  if (!force) {
    const raw = await uploader.get(manifestKey);
    if (raw) manifest = parseManifest(raw.toString('utf8'));
  }

  const plan = planUpload(names, manifest, { force, limit: options.limit });
  // 已在 manifest（icons / missing）而不必上传的数量；--limit 截断的部分不计入这里
  const skipped = names.length - planUpload(names, manifest, { force }).length;
  log.info(
    { listed: names.length, planned: plan.length, skipped, force, concurrency },
    '图标上传计划已生成',
  );

  const pendingUploaded: string[] = [];
  const pendingMissing: string[] = [];
  const failed: string[] = [];
  let bytes = 0;
  let uploadedTotal = 0;
  let missingTotal = 0;
  let dirty = 0;
  let flushChain: Promise<void> = Promise.resolve();

  // manifest 写入串行化，避免并发 worker 同时写同一对象
  const flush = async (): Promise<void> => {
    if (pendingUploaded.length === 0 && pendingMissing.length === 0) return;
    manifest = applyResults(
      manifest,
      { uploaded: pendingUploaded, missing: pendingMissing },
      new Date().toISOString(),
    );
    pendingUploaded.length = 0;
    pendingMissing.length = 0;
    dirty = 0;
    await uploader.put(manifestKey, Buffer.from(serializeManifest(manifest)), {
      contentType: MANIFEST_CONTENT_TYPE,
      cacheControl: MANIFEST_CACHE_CONTROL,
    });
    log.info(
      { uploaded: uploadedTotal, missing: missingTotal, failed: failed.length, total: plan.length },
      '图标上传进度（manifest 已写回）',
    );
  };
  const flushInBackground = (): Promise<void> => {
    flushChain = flushChain.then(flush, flush);
    return flushChain;
  };

  await mapWithConcurrency(plan, concurrency, async (name) => {
    try {
      const body = await withRelogin(() => source.fetchIcon(name));
      if (body === 'missing') {
        pendingMissing.push(name);
        missingTotal += 1;
      } else {
        await uploader.put(iconObjectKey(options.keyPrefix, name), body, {
          contentType: ICON_CONTENT_TYPE,
          cacheControl: ICON_CACHE_CONTROL,
        });
        pendingUploaded.push(name);
        uploadedTotal += 1;
        bytes += body.length;
      }
    } catch (err) {
      failed.push(name);
      log.warn({ err, name }, '图标上传失败');
    }
    dirty += 1;
    if (dirty >= flushEvery) {
      // 中途写回失败不中断：成功项会在下一次 / 收尾写回时一并持久化
      await flushInBackground().catch((err: unknown) => {
        log.warn({ err }, 'manifest 中途写回失败，稍后重试');
      });
    }
  });

  // 收尾写回必须成功，否则下一轮会从头重传已成功的对象
  await flush();

  return {
    listed: names.length,
    planned: plan.length,
    uploaded: uploadedTotal,
    skipped,
    missing: missingTotal,
    failed: failed.length,
    failedSamples: failed.slice(0, FAILED_SAMPLE_LIMIT),
    bytes,
    durationMs: Date.now() - startedAt,
  };
}
