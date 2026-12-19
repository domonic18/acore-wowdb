import type { Logger } from 'pino';

import { IMMUTABLE_CACHE_CONTROL } from './constants.js';
import type { Uploader } from './cos-uploader.js';
import { createManifestCodec, planUploadItems, type UploadManifest } from './manifest.js';
import { runIncrementalUpload, uploadSummary } from './upload-runner.js';

/**
 * 3D 模型资产管线：派生库 wowdb_models 收集 M2 / SKIN / BLP 键 → MPQ 读原始字节 → COS。
 * 进度唯一真相是 COS 的 `<prefix>/models-manifest.json`（models = 已上传；missing = MPQ 读不到，
 * 默认永久跳过，--force 时才重查）；网络 / COS 错误不入 manifest，下次自然续跑。
 */

export const MODEL_CONTENT_TYPE = 'application/octet-stream';

const DEFAULT_CONCURRENCY = 8;
/** 每完成 N 个对象写回一次 manifest：进程被杀最多重传 N 个 */
const DEFAULT_FLUSH_EVERY = 500;

export type ModelsManifest = UploadManifest<'models'>;

const modelsCodec = createManifestCodec('models', 'models-manifest.json');

export interface ModelCatalogSourceRow {
  readonly m2Key: string;
  readonly skinKey: string;
  readonly textures: readonly { readonly key: string }[];
}

export interface ModelObjectSource {
  /** 读取对象原始字节；MPQ 中不存在或编码不支持返回 null */
  readFile(key: string): Promise<Buffer | null>;
}

export function emptyModelsManifest(): ModelsManifest {
  return modelsCodec.empty();
}

export function parseModelsManifest(raw: string): ModelsManifest {
  return modelsCodec.parse(raw);
}

export function applyModelResults(
  manifest: ModelsManifest,
  results: { readonly uploaded: readonly string[]; readonly missing: readonly string[] },
  updatedAt: string,
): ModelsManifest {
  return modelsCodec.apply(manifest, results, updatedAt);
}

export function serializeModelsManifest(manifest: ModelsManifest): string {
  return modelsCodec.serialize(manifest);
}

export function modelObjectKey(prefix: string, key: string): string {
  return `${prefix}/models/${key}`;
}

export function modelsManifestObjectKey(prefix: string): string {
  return `${prefix}/models-manifest.json`;
}

/** wowdb_models 表行 → 去重升序的待传对象键（含扩展名：.m2 / .skin / .blp） */
export function buildModelCatalog(rows: readonly ModelCatalogSourceRow[]): string[] {
  const keys = new Set<string>();
  for (const row of rows) {
    keys.add(`${row.m2Key}.m2`);
    keys.add(`${row.skinKey}.skin`);
    for (const texture of row.textures) keys.add(`${texture.key}.blp`);
  }
  return [...keys].sort();
}

export interface PlanModelsOptions {
  readonly force: boolean;
  readonly limit?: number | undefined;
}

/** 待传 = 目录里既不在 models 也不在 missing 的键；force 时全量重传；limit 只截断待传列表 */
export function planModelsUpload(
  catalog: readonly string[],
  manifest: ModelsManifest,
  options: PlanModelsOptions,
): string[] {
  return planUploadItems(catalog, (key) => [key], modelsCodec.done(manifest), options);
}

export interface RunModelsUploadOptions {
  readonly catalog: readonly string[];
  readonly source: ModelObjectSource;
  readonly uploader: Uploader;
  /** 对象键前缀，如 wowdb → wowdb/models/<key> + wowdb/models-manifest.json */
  readonly keyPrefix: string;
  readonly concurrency?: number;
  readonly force?: boolean;
  readonly limit?: number | undefined;
  readonly manifestFlushEvery?: number;
  readonly log: Logger;
}

export interface ModelsUploadSummary {
  /** 目录总数（去重后的对象键数） */
  readonly listed: number;
  /** 本轮计划上传数 */
  readonly planned: number;
  readonly uploaded: number;
  /** 已在 manifest（models / missing）而未计划的数量 */
  readonly skipped: number;
  /** 本轮 MPQ 中读不到的数量 */
  readonly missing: number;
  /** 网络 / COS 失败的数量，> 0 时 CLI 退出码 1；成功项已持久化，重跑只补这些 */
  readonly failed: number;
  readonly failedSamples: readonly string[];
  readonly bytes: number;
  readonly durationMs: number;
}

export async function runModelsUpload(
  options: RunModelsUploadOptions,
): Promise<ModelsUploadSummary> {
  const { catalog, source, uploader, log, keyPrefix } = options;
  const outcome = await runIncrementalUpload({
    uploader,
    codec: modelsCodec,
    manifestKey: modelsManifestObjectKey(keyPrefix),
    items: catalog,
    keysOf: (key) => [key],
    concurrency: options.concurrency ?? DEFAULT_CONCURRENCY,
    flushEvery: options.manifestFlushEvery ?? DEFAULT_FLUSH_EVERY,
    force: options.force ?? false,
    limit: options.limit,
    log,
    messages: {
      plan: '模型上传计划已生成',
      progress: '模型上传进度（manifest 已写回）',
      flushWarn: 'models-manifest 中途写回失败，稍后重试',
      fail: '模型文件上传失败',
    },
    failLabel: (key) => key,
    failFields: (key) => ({ key }),
    process: async (key, report) => {
      const data = await source.readFile(key);
      if (!data) {
        report.missingKey(key);
        return 'missing';
      }
      await uploader.put(modelObjectKey(keyPrefix, key), data, {
        contentType: MODEL_CONTENT_TYPE,
        cacheControl: IMMUTABLE_CACHE_CONTROL,
      });
      report.uploadedKey(key, data.length);
      return 'uploaded';
    },
  });
  return uploadSummary(outcome);
}
