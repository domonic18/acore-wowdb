import type { Logger } from 'pino';
import { z } from 'zod';

import type { Uploader } from './cos-uploader.js';

/**
 * 生态预览图资产管线：派生库 wowdb_previews 的 (image_key, source_path, media_type) →
 * 经 acore-resouces GET /api/preview/file/<source_path> 下载原始图片 → COS。
 * 进度唯一真相是 COS 的 `<prefix>/previews-manifest.json`（previews = 已上传；missing = 源端 404 / 422，
 * 默认永久跳过，--force 时才重查）；网络 / COS 错误不入 manifest，下次自然续跑。
 */

export const PREVIEW_CACHE_CONTROL = 'public, max-age=86400';
const MANIFEST_CONTENT_TYPE = 'application/json; charset=utf-8';
const MANIFEST_CACHE_CONTROL = 'no-cache';

export const PREVIEWS_MANIFEST_VERSION = 1;

const DEFAULT_CONCURRENCY = 8;
/** 每完成 N 个对象写回一次 manifest：进程被杀最多重传 N 个 */
const DEFAULT_FLUSH_EVERY = 500;
const FAILED_SAMPLE_LIMIT = 10;

const previewsManifestSchema = z.object({
  version: z.literal(PREVIEWS_MANIFEST_VERSION),
  updatedAt: z.string().min(1),
  previews: z.array(z.string()),
  missing: z.array(z.string()),
});

export interface PreviewsManifest {
  readonly version: typeof PREVIEWS_MANIFEST_VERSION;
  readonly updatedAt: string;
  readonly previews: readonly string[];
  readonly missing: readonly string[];
}

export interface PreviewCatalogSourceRow {
  readonly imageKey: string;
  readonly sourcePath: string;
  readonly mediaType: string;
}

export interface PreviewCatalogEntry {
  /** COS 对象键前缀（image_key：`<source_kind>/<hash><ext>`） */
  readonly key: string;
  /** acore-resouces 相对路径（fetchImage 的入参） */
  readonly sourcePath: string;
  readonly mediaType: string;
}

export interface PreviewImageFetcher {
  /** 读取源端图片；404 / 422 返回 'missing' */
  fetchImage(relativePath: string): Promise<Buffer | 'missing'>;
}

export function emptyPreviewsManifest(): PreviewsManifest {
  return {
    version: PREVIEWS_MANIFEST_VERSION,
    updatedAt: new Date(0).toISOString(),
    previews: [],
    missing: [],
  };
}

export function parsePreviewsManifest(raw: string): PreviewsManifest {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error('previews-manifest.json 不是合法 JSON');
  }
  const parsed = previewsManifestSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`previews-manifest.json 格式不符：${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function applyPreviewResults(
  manifest: PreviewsManifest,
  results: { readonly uploaded: readonly string[]; readonly missing: readonly string[] },
  updatedAt: string,
): PreviewsManifest {
  return {
    version: PREVIEWS_MANIFEST_VERSION,
    updatedAt,
    previews: [...new Set([...manifest.previews, ...results.uploaded])].sort(),
    missing: [...new Set([...manifest.missing, ...results.missing])].sort(),
  };
}

export function serializePreviewsManifest(manifest: PreviewsManifest): string {
  return JSON.stringify(manifest);
}

export function previewObjectKey(prefix: string, key: string): string {
  return `${prefix}/previews/${key}`;
}

export function previewsManifestObjectKey(prefix: string): string {
  return `${prefix}/previews-manifest.json`;
}

/** wowdb_previews 表行 → 按 image_key 去重升序的目录（同图只传一次，取先出现的 source_path / media_type） */
export function buildPreviewCatalog(
  rows: readonly PreviewCatalogSourceRow[],
): PreviewCatalogEntry[] {
  const entries = new Map<string, PreviewCatalogEntry>();
  for (const row of rows) {
    if (entries.has(row.imageKey)) continue;
    entries.set(row.imageKey, {
      key: row.imageKey,
      sourcePath: row.sourcePath,
      mediaType: row.mediaType,
    });
  }
  return [...entries.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

export interface PlanPreviewsOptions {
  readonly force: boolean;
  readonly limit?: number | undefined;
}

/** 待传 = 目录里既不在 previews 也不在 missing 的键；force 时全量重传；limit 只截断待传列表 */
export function planPreviewsUpload(
  catalog: readonly PreviewCatalogEntry[],
  manifest: PreviewsManifest,
  options: PlanPreviewsOptions,
): PreviewCatalogEntry[] {
  const done = new Set([...manifest.previews, ...manifest.missing]);
  const plan = options.force ? [...catalog] : catalog.filter((entry) => !done.has(entry.key));
  return options.limit === undefined ? plan : plan.slice(0, options.limit);
}

export interface RunPreviewsUploadOptions {
  readonly catalog: readonly PreviewCatalogEntry[];
  readonly source: PreviewImageFetcher;
  readonly uploader: Uploader;
  /** 对象键前缀，如 wowdb → wowdb/previews/<key> + wowdb/previews-manifest.json */
  readonly keyPrefix: string;
  readonly concurrency?: number;
  readonly force?: boolean;
  readonly limit?: number | undefined;
  readonly manifestFlushEvery?: number;
  readonly log: Logger;
}

export interface PreviewsUploadSummary {
  /** 目录总数（去重后的 image_key 数） */
  readonly listed: number;
  /** 本轮计划上传数 */
  readonly planned: number;
  readonly uploaded: number;
  /** 已在 manifest（previews / missing）而未计划的数量 */
  readonly skipped: number;
  /** 本轮源端 404 / 422 的数量 */
  readonly missing: number;
  /** 网络 / COS 失败的数量，> 0 时 CLI 退出码 1；成功项已持久化，重跑只补这些 */
  readonly failed: number;
  readonly failedSamples: readonly string[];
  readonly bytes: number;
  readonly durationMs: number;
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

export async function runPreviewsUpload(
  options: RunPreviewsUploadOptions,
): Promise<PreviewsUploadSummary> {
  const startedAt = Date.now();
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const force = options.force ?? false;
  const flushEvery = options.manifestFlushEvery ?? DEFAULT_FLUSH_EVERY;
  const manifestKey = previewsManifestObjectKey(options.keyPrefix);
  const { catalog, source, uploader, log } = options;

  let manifest: PreviewsManifest = emptyPreviewsManifest();
  if (!force) {
    const raw = await uploader.get(manifestKey);
    if (raw) manifest = parsePreviewsManifest(raw.toString('utf8'));
  }

  const plan = planPreviewsUpload(catalog, manifest, { force, limit: options.limit });
  const skipped = catalog.length - planPreviewsUpload(catalog, manifest, { force }).length;
  log.info(
    { listed: catalog.length, planned: plan.length, skipped, force, concurrency },
    '预览图上传计划已生成',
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
    manifest = applyPreviewResults(
      manifest,
      { uploaded: pendingUploaded, missing: pendingMissing },
      new Date().toISOString(),
    );
    pendingUploaded.length = 0;
    pendingMissing.length = 0;
    dirty = 0;
    await uploader.put(manifestKey, Buffer.from(serializePreviewsManifest(manifest)), {
      contentType: MANIFEST_CONTENT_TYPE,
      cacheControl: MANIFEST_CACHE_CONTROL,
    });
    log.info(
      { uploaded: uploadedTotal, missing: missingTotal, failed: failed.length, total: plan.length },
      '预览图上传进度（manifest 已写回）',
    );
  };
  const flushInBackground = (): Promise<void> => {
    flushChain = flushChain.then(flush, flush);
    return flushChain;
  };

  await mapWithConcurrency(plan, concurrency, async (entry) => {
    try {
      const data = await source.fetchImage(entry.sourcePath);
      if (data === 'missing') {
        pendingMissing.push(entry.key);
        missingTotal += 1;
      } else {
        await uploader.put(previewObjectKey(options.keyPrefix, entry.key), data, {
          contentType: entry.mediaType,
          cacheControl: PREVIEW_CACHE_CONTROL,
        });
        pendingUploaded.push(entry.key);
        uploadedTotal += 1;
        bytes += data.length;
      }
    } catch (err) {
      failed.push(entry.key);
      log.warn({ err, key: entry.key }, '预览图上传失败');
    }
    dirty += 1;
    if (dirty >= flushEvery) {
      // 中途写回失败不中断：成功项会在下一次 / 收尾写回时一并持久化
      await flushInBackground().catch((err: unknown) => {
        log.warn({ err }, 'previews-manifest 中途写回失败，稍后重试');
      });
    }
  });

  // 收尾写回必须成功，否则下一轮会从头重传已成功的对象
  await flush();

  return {
    listed: catalog.length,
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
