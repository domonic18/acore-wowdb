import { resolveSoundPath, soundAudioKey } from '@acore-wowdb/shared';
import type { Logger } from 'pino';
import { z } from 'zod';

import type { AudioTranscoder } from './audio-transcoder.js';
import type { Uploader } from './cos-uploader.js';
import type { SoundSource } from './sound-extractor.js';

/**
 * 声音资产管线：SoundEntries.dbc 路径目录 → MPQ 提取原始音频 → ffmpeg 转 Ogg Opus → COS。
 * 进度唯一真相是 COS 的 `<prefix>/sounds-manifest.json`（sounds = 已上传；missing = MPQ 归档中读不到，
 * 默认永久跳过，--force 时才重查）；网络 / ffmpeg / COS 错误不入 manifest，下次自然续跑。
 */

/** 音频内容不变（源音频随客户端版本冻结），允许浏览器与 CDN 长缓存；--force 重传后需 PurgeUrlsCache */
export const SOUND_CONTENT_TYPE = 'audio/ogg';
export const SOUND_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const MANIFEST_CONTENT_TYPE = 'application/json; charset=utf-8';
const MANIFEST_CACHE_CONTROL = 'no-cache';

export const SOUNDS_MANIFEST_VERSION = 1;

const DEFAULT_CONCURRENCY = 8;
/** 每完成 N 个对象写回一次 manifest：进程被杀最多重传 N 个 */
const DEFAULT_FLUSH_EVERY = 500;
const FAILED_SAMPLE_LIMIT = 10;

const soundsManifestSchema = z.object({
  version: z.literal(SOUNDS_MANIFEST_VERSION),
  updatedAt: z.string().min(1),
  sounds: z.array(z.string()),
  missing: z.array(z.string()),
});

export interface SoundsManifest {
  readonly version: typeof SOUNDS_MANIFEST_VERSION;
  readonly updatedAt: string;
  readonly sounds: readonly string[];
  readonly missing: readonly string[];
}

export interface SoundCatalogEntry {
  /** 音频对象键（shared `soundAudioKey`，全局唯一） */
  readonly key: string;
  /** 该键对应的全部 SoundEntries 原始路径（不同扩展名 / 大小写可落到同一键），按出现顺序尝试 */
  readonly paths: readonly string[];
}

export interface SoundCatalogSourceEntry {
  readonly directoryBase: string;
  readonly fileNames: readonly string[];
}

export function emptySoundsManifest(): SoundsManifest {
  return {
    version: SOUNDS_MANIFEST_VERSION,
    updatedAt: new Date(0).toISOString(),
    sounds: [],
    missing: [],
  };
}

export function parseSoundsManifest(raw: string): SoundsManifest {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error('sounds-manifest.json 不是合法 JSON');
  }
  const parsed = soundsManifestSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`sounds-manifest.json 格式不符：${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function applySoundResults(
  manifest: SoundsManifest,
  results: { readonly uploaded: readonly string[]; readonly missing: readonly string[] },
  updatedAt: string,
): SoundsManifest {
  return {
    version: SOUNDS_MANIFEST_VERSION,
    updatedAt,
    sounds: [...new Set([...manifest.sounds, ...results.uploaded])].sort(),
    missing: [...new Set([...manifest.missing, ...results.missing])].sort(),
  };
}

export function serializeSoundsManifest(manifest: SoundsManifest): string {
  return JSON.stringify(manifest);
}

export function soundObjectKey(prefix: string, key: string): string {
  return `${prefix}/sounds/${key}.ogg`;
}

export function soundsManifestObjectKey(prefix: string): string {
  return `${prefix}/sounds-manifest.json`;
}

/** SoundEntries 目录扁平成按 audioKey 去重的上传目录（keys 升序；同键多路径合并） */
export function buildSoundCatalog(
  entries: readonly SoundCatalogSourceEntry[],
): SoundCatalogEntry[] {
  const pathsByKey = new Map<string, string[]>();
  for (const entry of entries) {
    for (const fileName of entry.fileNames) {
      if (fileName.trim() === '') continue;
      const path = resolveSoundPath(entry.directoryBase, fileName);
      if (path === '') continue;
      const key = soundAudioKey(path);
      if (key === '') continue;
      const list = pathsByKey.get(key) ?? [];
      if (!list.includes(path)) list.push(path);
      pathsByKey.set(key, list);
    }
  }
  return [...pathsByKey.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, paths]) => ({ key, paths }));
}

export interface PlanSoundsOptions {
  readonly force: boolean;
  readonly limit?: number | undefined;
}

/** 待传 = 目录里既不在 sounds 也不在 missing 的键；force 时全量重传；limit 只截断待传列表 */
export function planSoundsUpload(
  catalog: readonly SoundCatalogEntry[],
  manifest: SoundsManifest,
  options: PlanSoundsOptions,
): SoundCatalogEntry[] {
  const done = new Set([...manifest.sounds, ...manifest.missing]);
  const plan = options.force ? [...catalog] : catalog.filter((entry) => !done.has(entry.key));
  return options.limit === undefined ? plan : plan.slice(0, options.limit);
}

export interface RunSoundsUploadOptions {
  readonly catalog: readonly SoundCatalogEntry[];
  readonly source: SoundSource;
  readonly transcoder: AudioTranscoder;
  readonly uploader: Uploader;
  /** 对象键前缀，如 wowdb → wowdb/sounds/<key>.ogg + wowdb/sounds-manifest.json */
  readonly keyPrefix: string;
  readonly concurrency?: number;
  readonly force?: boolean;
  readonly limit?: number | undefined;
  readonly manifestFlushEvery?: number;
  readonly log: Logger;
}

export interface SoundsUploadSummary {
  /** 目录总数（按 audioKey 去重） */
  readonly listed: number;
  /** 本轮计划上传数 */
  readonly planned: number;
  readonly uploaded: number;
  /** 已在 manifest（sounds / missing）而未计划的数量 */
  readonly skipped: number;
  /** 本轮 MPQ 中全部候选路径都读不到的数量 */
  readonly missing: number;
  /** 网络 / ffmpeg / COS 失败的数量，> 0 时 CLI 退出码 1；成功项已持久化，重跑只补这些 */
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

export async function runSoundsUpload(
  options: RunSoundsUploadOptions,
): Promise<SoundsUploadSummary> {
  const startedAt = Date.now();
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const force = options.force ?? false;
  const flushEvery = options.manifestFlushEvery ?? DEFAULT_FLUSH_EVERY;
  const manifestKey = soundsManifestObjectKey(options.keyPrefix);
  const { catalog, source, transcoder, uploader, log } = options;

  let manifest: SoundsManifest = emptySoundsManifest();
  if (!force) {
    const raw = await uploader.get(manifestKey);
    if (raw) manifest = parseSoundsManifest(raw.toString('utf8'));
  }

  const plan = planSoundsUpload(catalog, manifest, { force, limit: options.limit });
  const skipped = catalog.length - planSoundsUpload(catalog, manifest, { force }).length;
  log.info(
    { listed: catalog.length, planned: plan.length, skipped, force, concurrency },
    '声音上传计划已生成',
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
    manifest = applySoundResults(
      manifest,
      { uploaded: pendingUploaded, missing: pendingMissing },
      new Date().toISOString(),
    );
    pendingUploaded.length = 0;
    pendingMissing.length = 0;
    dirty = 0;
    await uploader.put(manifestKey, Buffer.from(serializeSoundsManifest(manifest)), {
      contentType: MANIFEST_CONTENT_TYPE,
      cacheControl: MANIFEST_CACHE_CONTROL,
    });
    log.info(
      { uploaded: uploadedTotal, missing: missingTotal, failed: failed.length, total: plan.length },
      '声音上传进度（manifest 已写回）',
    );
  };
  const flushInBackground = (): Promise<void> => {
    flushChain = flushChain.then(flush, flush);
    return flushChain;
  };

  await mapWithConcurrency(plan, concurrency, async (entry) => {
    try {
      let audio: Buffer | null = null;
      let foundPath = '';
      for (const path of entry.paths) {
        const candidate = await source.extract(path);
        if (candidate) {
          audio = candidate;
          foundPath = path;
          break;
        }
      }
      if (!audio) {
        pendingMissing.push(entry.key);
        missingTotal += 1;
      } else {
        const ogg = await transcoder.toOgg(audio, foundPath);
        await uploader.put(soundObjectKey(options.keyPrefix, entry.key), ogg, {
          contentType: SOUND_CONTENT_TYPE,
          cacheControl: SOUND_CACHE_CONTROL,
        });
        pendingUploaded.push(entry.key);
        uploadedTotal += 1;
        bytes += ogg.length;
      }
    } catch (err) {
      failed.push(entry.key);
      log.warn({ err, key: entry.key }, '声音上传失败');
    }
    dirty += 1;
    if (dirty >= flushEvery) {
      // 中途写回失败不中断：成功项会在下一次 / 收尾写回时一并持久化
      await flushInBackground().catch((err: unknown) => {
        log.warn({ err }, 'sounds-manifest 中途写回失败，稍后重试');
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
