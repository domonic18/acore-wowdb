import type { DecodedBlp } from '@acore-wowdb/shared';
import type { Logger } from 'pino';

import { IMMUTABLE_CACHE_CONTROL } from './constants.js';
import type { Uploader } from './cos-uploader.js';
import { createManifestCodec, planUploadItems, type UploadManifest } from './manifest.js';
import { composeMapTexture, decodeMapTile, type MapTexturePlanEntry } from './map-textures.js';
import type { PngTranscoder } from './png-transcoder.js';
import { runIncrementalUpload } from './upload-runner.js';

/**
 * 世界地图贴图资产管线：WorldMapArea + MPQ WorldMap 瓦片 → 4×3 拼图 → ffmpeg PNG → COS。
 * 进度唯一真相是 COS 的 `<prefix>/maps-manifest.json`（maps = 已上传对象键；missing = 瓦片全部
 * 读不到或解码失败，默认永久跳过，--force 时才重查）；网络 / COS / ffmpeg 错误不入 manifest，下次续跑。
 */

export const MAP_CONTENT_TYPE = 'image/png';

const DEFAULT_CONCURRENCY = 4;
/** 每完成 N 个贴图条目写回一次 manifest：进程被杀最多重传 N 个 */
const DEFAULT_FLUSH_EVERY = 20;

export type MapsManifest = UploadManifest<'maps'>;

const mapsCodec = createManifestCodec('maps', 'maps-manifest.json');

export interface MapTileSource {
  /** 读取瓦片原始字节；MPQ 中不存在或编码不支持返回 null */
  readFile(key: string): Promise<Buffer | null>;
}

export function emptyMapsManifest(): MapsManifest {
  return mapsCodec.empty();
}

export function parseMapsManifest(raw: string): MapsManifest {
  return mapsCodec.parse(raw);
}

export function applyMapResults(
  manifest: MapsManifest,
  results: { readonly uploaded: readonly string[]; readonly missing: readonly string[] },
  updatedAt: string,
): MapsManifest {
  return mapsCodec.apply(manifest, results, updatedAt);
}

export function serializeMapsManifest(manifest: MapsManifest): string {
  return mapsCodec.serialize(manifest);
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
  return planUploadItems(entries, (entry) => entry.keys, mapsCodec.done(manifest), options);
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

export async function runMapsUpload(options: RunMapsUploadOptions): Promise<MapsUploadSummary> {
  const { entries, source, transcoder, uploader, log, keyPrefix } = options;
  const outcome = await runIncrementalUpload({
    uploader,
    codec: mapsCodec,
    manifestKey: mapsManifestObjectKey(keyPrefix),
    items: entries,
    keysOf: (entry) => entry.keys,
    concurrency: options.concurrency ?? DEFAULT_CONCURRENCY,
    flushEvery: options.manifestFlushEvery ?? DEFAULT_FLUSH_EVERY,
    force: options.force ?? false,
    limit: options.limit,
    log,
    messages: {
      plan: '地图贴图上传计划已生成',
      progress: '地图贴图上传进度（manifest 已写回）',
      flushWarn: 'maps-manifest 中途写回失败，稍后重试',
      fail: '地图贴图上传失败',
    },
    failLabel: (entry) => entry.keys[0]!,
    failFields: (entry) => ({ areaId: entry.areaId, floor: entry.floor }),
    process: async (entry, report) => {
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
        for (const key of entry.keys) report.missingKey(key);
        log.warn(
          { areaId: entry.areaId, floor: entry.floor, dir: entry.dir },
          '地图贴图瓦片全部缺失或解码失败',
        );
        return 'missing';
      }
      const png = await transcoder.toPng(composeMapTexture(decodedTiles), entry.keys[0]!);
      for (const key of entry.keys) {
        await uploader.put(mapObjectKey(keyPrefix, key), png, {
          contentType: MAP_CONTENT_TYPE,
          cacheControl: IMMUTABLE_CACHE_CONTROL,
        });
        report.uploadedKey(key, png.length);
      }
      return 'uploaded';
    },
  });
  return {
    listed: outcome.listed,
    planned: outcome.planned,
    uploaded: outcome.uploaded,
    uploadedKeys: outcome.uploadedKeys,
    skipped: outcome.skipped,
    missing: outcome.missing,
    failed: outcome.failed,
    failedSamples: outcome.failedSamples,
    bytes: outcome.bytes,
    durationMs: outcome.durationMs,
  };
}
