import type { Logger } from 'pino';

import type { Uploader } from './cos-uploader.js';
import { createManifestCodec, planUploadItems, type UploadManifest } from './manifest.js';
import { runIncrementalUpload, uploadSummary } from './upload-runner.js';

/**
 * 生态预览图资产管线：派生库 wowdb_previews 的 (image_key, source_path, media_type) →
 * 经 acore-resouces GET /api/preview/file/<source_path> 下载原始图片 → COS。
 * 进度唯一真相是 COS 的 `<prefix>/previews-manifest.json`（previews = 已上传；missing = 源端 404 / 422，
 * 默认永久跳过，--force 时才重查）；网络 / COS 错误不入 manifest，下次自然续跑。
 */

export const PREVIEW_CACHE_CONTROL = 'public, max-age=86400';

const DEFAULT_CONCURRENCY = 8;
/** 每完成 N 个对象写回一次 manifest：进程被杀最多重传 N 个 */
const DEFAULT_FLUSH_EVERY = 500;

export type PreviewsManifest = UploadManifest<'previews'>;

const previewsCodec = createManifestCodec('previews', 'previews-manifest.json');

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
  return previewsCodec.empty();
}

export function parsePreviewsManifest(raw: string): PreviewsManifest {
  return previewsCodec.parse(raw);
}

export function applyPreviewResults(
  manifest: PreviewsManifest,
  results: { readonly uploaded: readonly string[]; readonly missing: readonly string[] },
  updatedAt: string,
): PreviewsManifest {
  return previewsCodec.apply(manifest, results, updatedAt);
}

export function serializePreviewsManifest(manifest: PreviewsManifest): string {
  return previewsCodec.serialize(manifest);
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
  return planUploadItems(catalog, (entry) => [entry.key], previewsCodec.done(manifest), options);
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

export async function runPreviewsUpload(
  options: RunPreviewsUploadOptions,
): Promise<PreviewsUploadSummary> {
  const { catalog, source, uploader, log, keyPrefix } = options;
  const outcome = await runIncrementalUpload({
    uploader,
    codec: previewsCodec,
    manifestKey: previewsManifestObjectKey(keyPrefix),
    items: catalog,
    keysOf: (entry) => [entry.key],
    concurrency: options.concurrency ?? DEFAULT_CONCURRENCY,
    flushEvery: options.manifestFlushEvery ?? DEFAULT_FLUSH_EVERY,
    force: options.force ?? false,
    limit: options.limit,
    log,
    messages: {
      plan: '预览图上传计划已生成',
      progress: '预览图上传进度（manifest 已写回）',
      flushWarn: 'previews-manifest 中途写回失败，稍后重试',
      fail: '预览图上传失败',
    },
    failLabel: (entry) => entry.key,
    failFields: (entry) => ({ key: entry.key }),
    process: async (entry, report) => {
      const data = await source.fetchImage(entry.sourcePath);
      if (data === 'missing') {
        report.missingKey(entry.key);
        return 'missing';
      }
      await uploader.put(previewObjectKey(keyPrefix, entry.key), data, {
        contentType: entry.mediaType,
        cacheControl: PREVIEW_CACHE_CONTROL,
      });
      report.uploadedKey(entry.key, data.length);
      return 'uploaded';
    },
  });
  return uploadSummary(outcome);
}
