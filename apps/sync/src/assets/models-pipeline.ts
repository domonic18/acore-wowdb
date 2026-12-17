import type { Logger } from 'pino';
import { z } from 'zod';

import type { Uploader } from './cos-uploader.js';

/**
 * 3D 模型资产管线：派生库 wowdb_models 收集 M2 / SKIN / BLP 键 → MPQ 读原始字节 → COS。
 * 进度唯一真相是 COS 的 `<prefix>/models-manifest.json`（models = 已上传；missing = MPQ 读不到，
 * 默认永久跳过，--force 时才重查）；网络 / COS 错误不入 manifest，下次自然续跑。
 */

export const MODEL_CONTENT_TYPE = 'application/octet-stream';
export const MODEL_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const MANIFEST_CONTENT_TYPE = 'application/json; charset=utf-8';
const MANIFEST_CACHE_CONTROL = 'no-cache';

export const MODELS_MANIFEST_VERSION = 1;

const DEFAULT_CONCURRENCY = 8;
/** 每完成 N 个对象写回一次 manifest：进程被杀最多重传 N 个 */
const DEFAULT_FLUSH_EVERY = 500;
const FAILED_SAMPLE_LIMIT = 10;

const modelsManifestSchema = z.object({
  version: z.literal(MODELS_MANIFEST_VERSION),
  updatedAt: z.string().min(1),
  models: z.array(z.string()),
  missing: z.array(z.string()),
});

export interface ModelsManifest {
  readonly version: typeof MODELS_MANIFEST_VERSION;
  readonly updatedAt: string;
  readonly models: readonly string[];
  readonly missing: readonly string[];
}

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
  return {
    version: MODELS_MANIFEST_VERSION,
    updatedAt: new Date(0).toISOString(),
    models: [],
    missing: [],
  };
}

export function parseModelsManifest(raw: string): ModelsManifest {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error('models-manifest.json 不是合法 JSON');
  }
  const parsed = modelsManifestSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`models-manifest.json 格式不符：${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function applyModelResults(
  manifest: ModelsManifest,
  results: { readonly uploaded: readonly string[]; readonly missing: readonly string[] },
  updatedAt: string,
): ModelsManifest {
  return {
    version: MODELS_MANIFEST_VERSION,
    updatedAt,
    models: [...new Set([...manifest.models, ...results.uploaded])].sort(),
    missing: [...new Set([...manifest.missing, ...results.missing])].sort(),
  };
}

export function serializeModelsManifest(manifest: ModelsManifest): string {
  return JSON.stringify(manifest);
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
  const done = new Set([...manifest.models, ...manifest.missing]);
  const plan = options.force ? [...catalog] : catalog.filter((key) => !done.has(key));
  return options.limit === undefined ? plan : plan.slice(0, options.limit);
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

export async function runModelsUpload(
  options: RunModelsUploadOptions,
): Promise<ModelsUploadSummary> {
  const startedAt = Date.now();
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const force = options.force ?? false;
  const flushEvery = options.manifestFlushEvery ?? DEFAULT_FLUSH_EVERY;
  const manifestKey = modelsManifestObjectKey(options.keyPrefix);
  const { catalog, source, uploader, log } = options;

  let manifest: ModelsManifest = emptyModelsManifest();
  if (!force) {
    const raw = await uploader.get(manifestKey);
    if (raw) manifest = parseModelsManifest(raw.toString('utf8'));
  }

  const plan = planModelsUpload(catalog, manifest, { force, limit: options.limit });
  const skipped = catalog.length - planModelsUpload(catalog, manifest, { force }).length;
  log.info(
    { listed: catalog.length, planned: plan.length, skipped, force, concurrency },
    '模型上传计划已生成',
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
    manifest = applyModelResults(
      manifest,
      { uploaded: pendingUploaded, missing: pendingMissing },
      new Date().toISOString(),
    );
    pendingUploaded.length = 0;
    pendingMissing.length = 0;
    dirty = 0;
    await uploader.put(manifestKey, Buffer.from(serializeModelsManifest(manifest)), {
      contentType: MANIFEST_CONTENT_TYPE,
      cacheControl: MANIFEST_CACHE_CONTROL,
    });
    log.info(
      { uploaded: uploadedTotal, missing: missingTotal, failed: failed.length, total: plan.length },
      '模型上传进度（manifest 已写回）',
    );
  };
  const flushInBackground = (): Promise<void> => {
    flushChain = flushChain.then(flush, flush);
    return flushChain;
  };

  await mapWithConcurrency(plan, concurrency, async (key) => {
    try {
      const data = await source.readFile(key);
      if (!data) {
        pendingMissing.push(key);
        missingTotal += 1;
      } else {
        await uploader.put(modelObjectKey(options.keyPrefix, key), data, {
          contentType: MODEL_CONTENT_TYPE,
          cacheControl: MODEL_CACHE_CONTROL,
        });
        pendingUploaded.push(key);
        uploadedTotal += 1;
        bytes += data.length;
      }
    } catch (err) {
      failed.push(key);
      log.warn({ err, key }, '模型文件上传失败');
    }
    dirty += 1;
    if (dirty >= flushEvery) {
      // 中途写回失败不中断：成功项会在下一次 / 收尾写回时一并持久化
      await flushInBackground().catch((err: unknown) => {
        log.warn({ err }, 'models-manifest 中途写回失败，稍后重试');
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
