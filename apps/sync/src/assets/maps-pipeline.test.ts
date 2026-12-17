import type { Logger } from 'pino';
import pino from 'pino';
import { describe, expect, it } from 'vitest';

import type { ObjectMetadata, Uploader } from './cos-uploader.js';
import {
  MAP_TILE_SIZE,
  MAP_TEXTURE_HEIGHT,
  MAP_TEXTURE_WIDTH,
  type MapTexturePlanEntry,
} from './map-textures.js';
import {
  applyMapResults,
  emptyMapsManifest,
  mapObjectKey,
  mapsManifestObjectKey,
  parseMapsManifest,
  planMapsUpload,
  runMapsUpload,
  serializeMapsManifest,
  type MapTileSource,
  type MapsManifest,
  type RunMapsUploadOptions,
} from './maps-pipeline.js';
import type { PngTranscoder, RgbaImage } from './png-transcoder.js';

const log: Logger = pino({ level: 'silent' });
const PREFIX = 'wowdb';
const MANIFEST_KEY = mapsManifestObjectKey(PREFIX);

const BLP_DATA_OFFSET = 1172;

/** 256×256 单色不透明调色板 BLP（调色板 1 项，像素索引全 0） */
function tileBlp(r: number, g: number, b: number): Buffer {
  const bytes = Buffer.alloc(BLP_DATA_OFFSET + MAP_TILE_SIZE * MAP_TILE_SIZE);
  bytes.write('BLP2', 0, 'ascii');
  bytes[8] = 1;
  bytes[9] = 0;
  bytes[10] = 0;
  bytes.writeUInt32LE(MAP_TILE_SIZE, 12);
  bytes.writeUInt32LE(MAP_TILE_SIZE, 16);
  bytes.writeUInt32LE(BLP_DATA_OFFSET, 20);
  bytes[148] = b;
  bytes[149] = g;
  bytes[150] = r;
  bytes[151] = 255;
  return bytes;
}

const VALID_TILE = tileBlp(255, 0, 0);

interface PutRecord {
  readonly key: string;
  readonly body: Buffer;
  readonly metadata: ObjectMetadata;
}

function fakeUploader(
  initial: Record<string, Buffer> = {},
  failKey?: string,
): { uploader: Uploader; puts: PutRecord[] } {
  const puts: PutRecord[] = [];
  const store = { ...initial };
  return {
    puts,
    uploader: {
      async put(key, body, metadata) {
        if (key === failKey) throw new Error(`COS putObject ${key} → 503`);
        store[key] = body;
        puts.push({ key, body, metadata });
      },
      async get(key) {
        return store[key] ?? null;
      },
    },
  };
}

function fakeTileSource(files: Record<string, Buffer>, failKey?: string): MapTileSource {
  return {
    async readFile(key) {
      if (key === failKey) throw new Error(`MPQ 读取失败 ${key}`);
      return files[key] ?? null;
    },
  };
}

function fakeTranscoder(failLabel?: string): {
  transcoder: PngTranscoder;
  calls: { label: string; image: RgbaImage }[];
} {
  const calls: { label: string; image: RgbaImage }[] = [];
  return {
    calls,
    transcoder: {
      async toPng(image, label) {
        calls.push({ label, image });
        if (label === failLabel) throw new Error(`ffmpeg 转码失败（${label}）退出码 1`);
        return Buffer.from(`png:${label}:${image.width}x${image.height}`);
      },
    },
  };
}

function entry(
  areaId: number,
  keys: readonly string[],
  tileKeys: readonly string[],
  floor = 0,
): MapTexturePlanEntry {
  return {
    areaId,
    dir: `d${areaId}`,
    floor,
    keys,
    tiles: tileKeys.map((fileKey, index) => ({ tile: index + 1, fileKey })),
  };
}

const ENTRIES: readonly MapTexturePlanEntry[] = [
  entry(1, ['1.png'], ['a/t1.blp', 'a/t2.blp']),
  entry(2, ['2-1.png', '2.png'], ['b/f1.blp'], 1),
  entry(2, ['2-2.png'], ['b/f2.blp'], 2),
  entry(3, ['3.png'], ['d/missing.blp']),
];

const TILE_FILES: Record<string, Buffer> = {
  'a/t1.blp': VALID_TILE,
  'a/t2.blp': VALID_TILE,
  'b/f1.blp': VALID_TILE,
  'b/f2.blp': VALID_TILE,
};

function manifestBuffer(manifest: MapsManifest): Buffer {
  return Buffer.from(serializeMapsManifest(manifest));
}

async function run(
  overrides: Partial<RunMapsUploadOptions> & Pick<RunMapsUploadOptions, 'uploader'>,
): Promise<ReturnType<typeof runMapsUpload>> {
  return runMapsUpload({
    keyPrefix: PREFIX,
    log,
    concurrency: 1,
    entries: ENTRIES,
    source: fakeTileSource(TILE_FILES),
    transcoder: fakeTranscoder().transcoder,
    ...overrides,
  });
}

describe('maps manifest', () => {
  it('当 manifest 合法时应能解析', () => {
    const manifest: MapsManifest = {
      version: 1,
      updatedAt: '2026-12-17T00:00:00.000Z',
      maps: ['1.png', '2-1.png'],
      missing: ['3.png'],
    };
    expect(parseMapsManifest(serializeMapsManifest(manifest))).toEqual(manifest);
  });

  it('当 manifest 不是合法 JSON 时应抛错', () => {
    expect(() => parseMapsManifest('{not json')).toThrow('maps-manifest.json 不是合法 JSON');
  });

  it('当 manifest 结构不符时应抛错', () => {
    expect(() => parseMapsManifest(JSON.stringify({ version: 2 }))).toThrow(
      'maps-manifest.json 格式不符',
    );
  });

  it('当合并结果时应去重并排序', () => {
    const merged = applyMapResults(
      { ...emptyMapsManifest(), maps: ['2.png'] },
      { uploaded: ['1.png', '2.png'], missing: ['3.png'] },
      '2026-12-17T00:00:00.000Z',
    );
    expect(merged.maps).toEqual(['1.png', '2.png']);
    expect(merged.missing).toEqual(['3.png']);
  });

  it('当拼接对象键时应使用 maps 前缀', () => {
    expect(mapObjectKey(PREFIX, '37.png')).toBe('wowdb/maps/37.png');
    expect(mapsManifestObjectKey(PREFIX)).toBe('wowdb/maps-manifest.json');
  });
});

describe('planMapsUpload', () => {
  const manifest: MapsManifest = {
    ...emptyMapsManifest(),
    maps: ['1.png', '2-1.png', '2.png'],
    missing: ['3.png'],
  };

  it('当未 force 时应跳过全部输出键都已完成或缺失的条目', () => {
    expect(planMapsUpload(ENTRIES, manifest, { force: false }).map((item) => item.keys)).toEqual([
      ['2-2.png'],
    ]);
  });

  it('当条目仅别名未完成时应重新计划该条目', () => {
    const partial: MapsManifest = { ...manifest, maps: ['1.png', '2-1.png'] };
    expect(planMapsUpload(ENTRIES, partial, { force: false }).map((item) => item.keys)).toEqual([
      ['2-1.png', '2.png'],
      ['2-2.png'],
    ]);
  });

  it('当 force 时应全量重传', () => {
    expect(planMapsUpload(ENTRIES, manifest, { force: true })).toEqual(ENTRIES);
  });

  it('当带 limit 时应只截断待传列表', () => {
    expect(
      planMapsUpload(ENTRIES, emptyMapsManifest(), { force: false, limit: 2 }).map(
        (item) => item.keys,
      ),
    ).toEqual([['1.png'], ['2-1.png', '2.png']]);
  });
});

describe('runMapsUpload', () => {
  it('当 COS 为空时应拼图转码上传并写入 manifest（失败瓦片记 missing）', async () => {
    const { uploader, puts } = fakeUploader();
    const { transcoder, calls } = fakeTranscoder();
    const summary = await run({ uploader, transcoder });

    expect(summary).toMatchObject({
      listed: 4,
      planned: 4,
      uploaded: 3,
      uploadedKeys: 4,
      skipped: 0,
      missing: 1,
      failed: 0,
    });
    expect(calls.map((call) => call.label)).toEqual(['1.png', '2-1.png', '2-2.png']);
    for (const call of calls) {
      expect(call.image.width).toBe(MAP_TEXTURE_WIDTH);
      expect(call.image.height).toBe(MAP_TEXTURE_HEIGHT);
    }
    const mapPuts = puts.filter((put) => put.key !== MANIFEST_KEY);
    expect(mapPuts.map((put) => put.key)).toEqual([
      mapObjectKey(PREFIX, '1.png'),
      mapObjectKey(PREFIX, '2-1.png'),
      mapObjectKey(PREFIX, '2.png'),
      mapObjectKey(PREFIX, '2-2.png'),
    ]);
    const aliasPut = mapPuts.find((put) => put.key === mapObjectKey(PREFIX, '2.png'));
    const floorPut = mapPuts.find((put) => put.key === mapObjectKey(PREFIX, '2-1.png'));
    expect(aliasPut?.body).toEqual(floorPut?.body);
    for (const put of mapPuts) {
      expect(put.metadata).toEqual({
        contentType: 'image/png',
        cacheControl: 'public, max-age=31536000, immutable',
      });
    }
    const manifestPut = puts.find((put) => put.key === MANIFEST_KEY);
    expect(manifestPut?.metadata).toEqual({
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'no-cache',
    });
    const manifest = parseMapsManifest(manifestPut!.body.toString('utf8'));
    expect(manifest.maps).toEqual(['1.png', '2-1.png', '2-2.png', '2.png']);
    expect(manifest.missing).toEqual(['3.png']);
    expect(summary.bytes).toBeGreaterThan(0);
  });

  it('当瓦片字节不是合法 BLP 或尺寸不符时应视为缺失', async () => {
    const { uploader } = fakeUploader();
    const badEntry = entry(9, ['9.png'], ['bad/x.blp', 'bad/y.blp']);
    const summary = await run({
      uploader,
      entries: [badEntry],
      source: fakeTileSource({
        'bad/x.blp': Buffer.from('not a blp'),
        'bad/y.blp': tileBlp(1, 1, 1).subarray(0, 16),
      }),
    });

    expect(summary).toMatchObject({ listed: 1, planned: 1, uploaded: 0, missing: 1, failed: 0 });
  });

  it('当仅有部分瓦片可解码时应上传有效瓦片并保持缺失区域透明', async () => {
    const { uploader } = fakeUploader();
    const { transcoder, calls } = fakeTranscoder();
    const partial = entry(9, ['9.png'], ['a/t1.blp', 'a/missing.blp']);
    const summary = await run({
      uploader,
      entries: [partial],
      transcoder,
      source: fakeTileSource(TILE_FILES),
    });

    expect(summary).toMatchObject({ listed: 1, planned: 1, uploaded: 1, missing: 0, failed: 0 });
    const image = calls[0]!.image;
    expect(Array.from(image.rgba.subarray(0, 4))).toEqual([255, 0, 0, 255]);
    expect(Array.from(image.rgba.subarray(MAP_TILE_SIZE * 4, MAP_TILE_SIZE * 4 + 4))).toEqual([
      0, 0, 0, 0,
    ]);
  });

  it('当 manifest 已有记录时应只补传未完成条目', async () => {
    const manifest: MapsManifest = {
      version: 1,
      updatedAt: '2026-12-16T00:00:00.000Z',
      maps: ['1.png', '2-1.png', '2.png'],
      missing: ['3.png'],
    };
    const { uploader } = fakeUploader({ [MANIFEST_KEY]: manifestBuffer(manifest) });
    const summary = await run({ uploader });

    expect(summary).toMatchObject({
      listed: 4,
      planned: 1,
      uploaded: 1,
      uploadedKeys: 1,
      skipped: 3,
      missing: 0,
    });
  });

  it('当 force 时应忽略 manifest 记录全量重传', async () => {
    const manifest: MapsManifest = {
      ...emptyMapsManifest(),
      maps: ['1.png', '2-1.png', '2.png', '2-2.png'],
      missing: ['3.png'],
    };
    const { uploader } = fakeUploader({ [MANIFEST_KEY]: manifestBuffer(manifest) });
    const summary = await run({ uploader, force: true });

    expect(summary).toMatchObject({
      listed: 4,
      planned: 4,
      uploaded: 3,
      uploadedKeys: 4,
      skipped: 0,
      missing: 1,
    });
  });

  it('当带 limit 时应只处理前 N 个待传条目', async () => {
    const { uploader } = fakeUploader();
    const summary = await run({ uploader, limit: 2 });

    expect(summary).toMatchObject({
      listed: 4,
      planned: 2,
      uploaded: 2,
      uploadedKeys: 3,
      skipped: 0,
      missing: 0,
    });
  });

  it('当 COS 上传失败时应计入 failed 且不写入 manifest', async () => {
    const { uploader } = fakeUploader({}, mapObjectKey(PREFIX, '1.png'));
    const summary = await run({ uploader });

    expect(summary).toMatchObject({ uploaded: 2, missing: 1, failed: 1 });
    expect(summary.failedSamples).toEqual(['1.png']);
    const manifest = parseMapsManifest((await uploader.get(MANIFEST_KEY))!.toString('utf8'));
    expect(manifest.maps).toEqual(['2-1.png', '2-2.png', '2.png']);
    expect(manifest.missing).toEqual(['3.png']);
  });

  it('当 ffmpeg 转码失败时应计入 failed 而不标记缺失', async () => {
    const { uploader } = fakeUploader();
    const summary = await run({
      uploader,
      transcoder: fakeTranscoder('2-2.png').transcoder,
    });

    expect(summary).toMatchObject({ uploaded: 2, missing: 1, failed: 1 });
    expect(summary.failedSamples).toEqual(['2-2.png']);
    const manifest = parseMapsManifest((await uploader.get(MANIFEST_KEY))!.toString('utf8'));
    expect(manifest.maps).toEqual(['1.png', '2-1.png', '2.png']);
    expect(manifest.missing).toEqual(['3.png']);
  });

  it('当 MPQ 读取抛错时应计入 failed 而不标记缺失', async () => {
    const { uploader } = fakeUploader();
    const summary = await run({
      uploader,
      source: fakeTileSource(TILE_FILES, 'd/missing.blp'),
    });

    expect(summary).toMatchObject({ uploaded: 3, missing: 0, failed: 1 });
    expect(summary.failedSamples).toEqual(['3.png']);
    const manifest = parseMapsManifest((await uploader.get(MANIFEST_KEY))!.toString('utf8'));
    expect(manifest.missing).toEqual([]);
  });
});
