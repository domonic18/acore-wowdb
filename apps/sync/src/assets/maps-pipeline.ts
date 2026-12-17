import type { DecodedBlp } from '@acore-wowdb/shared';
import type { Logger } from 'pino';
import { z } from 'zod';

import type { Uploader } from './cos-uploader.js';
import { composeMapTexture, decodeMapTile, type MapTexturePlanEntry } from './map-textures.js';
import type { PngTranscoder } from './png-transcoder.js';

/**
 * 世界地图贴图资产管线：WorldMapArea + MPQ WorldMap 瓦片 → 4×3 拼图 → ffmpeg PNG → COS。
 * 进度唯一真相是 COS 的 `<prefix>/maps-manifest.json`（maps = 已上传对象键；missing = 瓦片全部
 * 读不到或解码失败，默认永久跳过，--force 时才重查）；网络 / COS / ffmpeg 错误不入 manifest，下次续跑。
 */

export const MAP_CONTENT_TYPE = 'image/png';
export const MAP_CACHE_CONTROL = 'public, max-age=31536000, immutable';
const MANIFEST_CONTENT_TYPE = 'application/json; charset=utf-8';
const MANIFEST_CACHE_CONTROL = 'no-cache';

export const MAPS_MANIFEST_VERSION = 1;

const DEFAULT_CONCURRENCY = 4;
/** 每完成 N 个贴图条目写回一次 manifest：进程被杀最多重传 N 个 */
const DEFAULT_FLUSH_EVERY = 20;
const FAILED_SAMPLE_LIMIT = 10;

const mapsManifestSchema = z.object({
  version: z.literal(MAPS_MANIFEST_VERSION),
  updatedAt: z.string().min(1),
  maps: z.array(z.string()),
  missing: z.array(z.string()),
});

export interface MapsManifest {
  readonly version: typeof MAPS_MANIFEST_VERSION;
  readonly updatedAt: string;
  /** 已上传的对象键后缀（如 37.png / 4395-1.png / 4395.png） */
  readonly maps: readonly string[];
  readonly missing: readonly string[];
}

export interface MapTileSource {
  /** 读取瓦片原始字节；MPQ 中不存在或编码不支持返回 null */
  readFile(key: string): Promise<Buffer | null>;
}

export function emptyMapsManifest(): MapsManifest {
  return {
    version: MAPS_MANIFEST_VERSION,
    updatedAt: new Date(0).toISOString(),
    maps: [],
    missing: [],
  };
}

export function parseMapsManifest(raw: string): MapsManifest {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error('maps-manifest.json 不是合法 JSON');
  }
  const parsed = mapsManifestSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`maps-manifest.json 格式不符：${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

export function applyMapResults(
  manifest: MapsManifest,
  results: { readonly uploaded: readonly string[]; readonly missing: readonly string[] },
  updatedAt: string,
): MapsManifest {
  return {
    version: MAPS_MANIFEST_VERSION,
    updatedAt,
    maps: [...new Set([...manifest.maps, ...results.uploaded])].sort(),
    missing: [...new Set([...manifest.missing, ...results.missing])].sort(),
  };
}

export function serializeMapsManifest(manifest: MapsManifest): string {
  return JSON.stringify(manifest);
}

export function mapObjectKey(prefix: string, key: string): string {
  return `${prefix}/maps/${key}`;
}

export function mapsManifestObjectKey(prefix: string): string {
  return `${prefix}/maps-manifest.json`;
}

export interface PlanMapsOptions {
  readonly force: boolean;
  readonly limit?: number | undefined;
}

/** 待传 = 任一输出键既不在 maps 也不在 missing 的条目；force 时全量重传；limit 只截断待传列表 */
export function planMapsUpload(
  entries: readonly MapTexturePlanEntry[],
  manifest: MapsManifest,
  options: PlanMapsOptions,
): MapTexturePlanEntry[] {
  const done = new Set([...manifest.maps, ...manifest.missing]);
  const plan = options.force
    ? [...entries]
    : entries.filter((entry) => entry.keys.some((key) => !done.has(key)));
  return options.limit === undefined ? plan : plan.slice(0, options.limit);
}

export interface RunMapsUploadOptions {
  readonly entries: readonly MapTexturePlanEntry[];
  readonly source: MapTileSource;
  readonly transcoder: PngTranscoder;
  readonly uploader: Uploader;
  /** 对象键前缀，如 wowdb → wowdb/maps/<key> + wowdb/maps-manifest.json */
  readonly keyPrefix: string;
  readonly concurrency?: number;
  readonly force?: boolean;
  readonly limit?: number | undefined;
  readonly manifestFlushEvery?: number;
  readonly log: Logger;
}

export interface MapsUploadSummary {
  /** 贴图条目总数（单层一条，多层每层一条） */
  readonly listed: number;
  /** 本轮计划上传条目数 */
  readonly planned: number;
  /** 本轮成功上传的条目数 */
  readonly uploaded: number;
  /** 本轮成功上传的对象键数（多层贴图最低层含 `<areaId>.png` 别名） */
  readonly uploadedKeys: number;
  /** 已在 manifest（maps / missing）而未计划的条目数 */
  readonly skipped: number;
  /** 本轮瓦片全部读不到 / 解码失败的条目数 */
  readonly missing: number;
  /** 网络 / ffmpeg / COS 失败条目数，> 0 时 CLI 退出码 1；成功项已持久化，重跑只补这些 */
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

export async function runMapsUpload(options: RunMapsUploadOptions): Promise<MapsUploadSummary> {
  const startedAt = Date.now();
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const force = options.force ?? false;
  const flushEvery = options.manifestFlushEvery ?? DEFAULT_FLUSH_EVERY;
  const manifestKey = mapsManifestObjectKey(options.keyPrefix);
  const { entries, source, transcoder, uploader, log } = options;

  let manifest: MapsManifest = emptyMapsManifest();
  if (!force) {
    const raw = await uploader.get(manifestKey);
    if (raw) manifest = parseMapsManifest(raw.toString('utf8'));
  }

  const plan = planMapsUpload(entries, manifest, { force, limit: options.limit });
  const skipped = entries.length - planMapsUpload(entries, manifest, { force }).length;
  log.info(
    { listed: entries.length, planned: plan.length, skipped, force, concurrency },
    '地图贴图上传计划已生成',
  );

  const pendingUploaded: string[] = [];
  const pendingMissing: string[] = [];
  const failed: string[] = [];
  let bytes = 0;
  let uploadedTotal = 0;
  let uploadedKeys = 0;
  let missingTotal = 0;
  let dirty = 0;
  let manifestDirty = false;
  let flushChain: Promise<void> = Promise.resolve();

  // manifest 写入串行化，避免并发 worker 同时写同一对象；写失败时保留 manifestDirty 供下次重试
  const flush = async (): Promise<void> => {
    if (pendingUploaded.length > 0 || pendingMissing.length > 0) {
      manifest = applyMapResults(
        manifest,
        { uploaded: pendingUploaded, missing: pendingMissing },
        new Date().toISOString(),
      );
      pendingUploaded.length = 0;
      pendingMissing.length = 0;
      manifestDirty = true;
    }
    if (!manifestDirty) return;
    await uploader.put(manifestKey, Buffer.from(serializeMapsManifest(manifest)), {
      contentType: MANIFEST_CONTENT_TYPE,
      cacheControl: MANIFEST_CACHE_CONTROL,
    });
    manifestDirty = false;
    log.info(
      { uploaded: uploadedTotal, missing: missingTotal, failed: failed.length, total: plan.length },
      '地图贴图上传进度（manifest 已写回）',
    );
  };
  const flushInBackground = (): Promise<void> => {
    flushChain = flushChain.then(flush, flush);
    return flushChain;
  };

  await mapWithConcurrency(plan, concurrency, async (entry) => {
    try {
      const bytesByTile = await Promise.all(
        entry.tiles.map(async (tile) => ({
          tile: tile.tile,
          data: await source.readFile(tile.fileKey),
        })),
      );
      const decodedTiles = new Map<number, DecodedBlp>();
      for (const { tile, data } of bytesByTile) {
        if (!data) continue;
        const decoded = decodeMapTile(data);
        if (decoded) decodedTiles.set(tile, decoded);
      }
      if (decodedTiles.size === 0) {
        pendingMissing.push(...entry.keys);
        missingTotal += 1;
        log.warn(
          { areaId: entry.areaId, floor: entry.floor, dir: entry.dir },
          '地图贴图瓦片全部缺失或解码失败',
        );
      } else {
        const png = await transcoder.toPng(composeMapTexture(decodedTiles), entry.keys[0]!);
        for (const key of entry.keys) {
          await uploader.put(mapObjectKey(options.keyPrefix, key), png, {
            contentType: MAP_CONTENT_TYPE,
            cacheControl: MAP_CACHE_CONTROL,
          });
          pendingUploaded.push(key);
          uploadedKeys += 1;
          bytes += png.length;
        }
        uploadedTotal += 1;
      }
    } catch (err) {
      failed.push(entry.keys[0]!);
      log.warn({ err, areaId: entry.areaId, floor: entry.floor }, '地图贴图上传失败');
    }
    dirty += 1;
    if (dirty >= flushEvery) {
      // 中途写回失败不中断：成功项会在下一次 / 收尾写回时一并持久化
      await flushInBackground().catch((err: unknown) => {
        log.warn({ err }, 'maps-manifest 中途写回失败，稍后重试');
      });
    }
  });

  // 收尾写回必须成功，否则下一轮会从头重传已成功的对象
  await flush();

  return {
    listed: entries.length,
    planned: plan.length,
    uploaded: uploadedTotal,
    uploadedKeys,
    skipped,
    missing: missingTotal,
    failed: failed.length,
    failedSamples: failed.slice(0, FAILED_SAMPLE_LIMIT),
    bytes,
    durationMs: Date.now() - startedAt,
  };
}
