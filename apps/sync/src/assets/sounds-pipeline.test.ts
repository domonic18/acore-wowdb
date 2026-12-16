import type { Logger } from 'pino';
import pino from 'pino';
import { describe, expect, it } from 'vitest';

import type { AudioTranscoder } from './audio-transcoder.js';
import type { ObjectMetadata, Uploader } from './cos-uploader.js';
import type { SoundSource } from './sound-extractor.js';
import {
  applySoundResults,
  buildSoundCatalog,
  emptySoundsManifest,
  parseSoundsManifest,
  planSoundsUpload,
  runSoundsUpload,
  serializeSoundsManifest,
  soundObjectKey,
  soundsManifestObjectKey,
  type RunSoundsUploadOptions,
  type SoundCatalogEntry,
  type SoundsManifest,
} from './sounds-pipeline.js';

const log: Logger = pino({ level: 'silent' });
const PREFIX = 'wowdb';
const MANIFEST_KEY = soundsManifestObjectKey(PREFIX);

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

function fakeSource(files: Record<string, Buffer>, failPath?: string): SoundSource {
  return {
    async extract(path) {
      if (path === failPath) throw new Error(`MPQ 读取失败 ${path}`);
      return files[path] ?? null;
    },
  };
}

function fakeTranscoder(options: { failPathPart?: string } = {}): AudioTranscoder & {
  calls: { path: string; input: Buffer }[];
} {
  const calls: { path: string; input: Buffer }[] = [];
  return {
    calls,
    async toOgg(input, path) {
      calls.push({ path, input });
      if (options.failPathPart && path.includes(options.failPathPart)) {
        throw new Error(`ffmpeg 转码失败（${path}）`);
      }
      return Buffer.from(`ogg:${path}`);
    },
  };
}

function manifestBuffer(manifest: SoundsManifest): Buffer {
  return Buffer.from(serializeSoundsManifest(manifest));
}

async function run(
  overrides: Partial<RunSoundsUploadOptions> &
    Pick<RunSoundsUploadOptions, 'catalog' | 'source' | 'transcoder' | 'uploader'>,
): Promise<ReturnType<typeof runSoundsUpload>> {
  return runSoundsUpload({ keyPrefix: PREFIX, log, ...overrides });
}

const CATALOG = buildSoundCatalog([
  { directoryBase: 'Sound\\Test', fileNames: ['a.wav', 'b.wav', 'c.wav'] },
]);

describe('buildSoundCatalog', () => {
  it('当不同大小写 / 扩展名 / 分隔符落到同一键时应合并候选路径并按 key 升序', () => {
    const catalog = buildSoundCatalog([
      { directoryBase: 'Sound\\Item', fileNames: ['Axe.WAV', 'b.wav'] },
      { directoryBase: '/sound/item/', fileNames: ['axe.wav', 'axe.mp3'] },
    ]);
    expect(catalog).toEqual([
      {
        key: 'sound/item/axe',
        paths: ['Sound\\Item\\Axe.WAV', 'sound\\item\\axe.wav', 'sound\\item\\axe.mp3'],
      },
      { key: 'sound/item/b', paths: ['Sound\\Item\\b.wav'] },
    ]);
  });

  it('当文件名为空白时应跳过，不产生以目录名兜底的伪条目', () => {
    expect(buildSoundCatalog([{ directoryBase: 'Sound\\Test', fileNames: ['', '   '] }])).toEqual(
      [],
    );
  });
});

describe('sounds manifest', () => {
  it('当 manifest 合法时应能解析', () => {
    const manifest: SoundsManifest = {
      version: 1,
      updatedAt: '2026-12-17T00:00:00.000Z',
      sounds: ['sound/b'],
      missing: ['sound/a'],
    };
    expect(parseSoundsManifest(serializeSoundsManifest(manifest))).toEqual(manifest);
  });

  it('当 manifest 不是合法 JSON 时应抛错', () => {
    expect(() => parseSoundsManifest('{not json')).toThrow('sounds-manifest.json 不是合法 JSON');
  });

  it('当 manifest 结构不符时应抛错', () => {
    expect(() => parseSoundsManifest(JSON.stringify({ version: 2 }))).toThrow(
      'sounds-manifest.json 格式不符',
    );
  });

  it('当合并结果时应去重并排序', () => {
    const merged = applySoundResults(
      { ...emptySoundsManifest(), sounds: ['sound/b'] },
      { uploaded: ['sound/a', 'sound/b'], missing: ['sound/z'] },
      '2026-12-17T00:00:00.000Z',
    );
    expect(merged.sounds).toEqual(['sound/a', 'sound/b']);
    expect(merged.missing).toEqual(['sound/z']);
  });
});

describe('planSoundsUpload', () => {
  const manifest: SoundsManifest = {
    ...emptySoundsManifest(),
    sounds: ['sound/test/a'],
    missing: ['sound/test/b'],
  };

  it('当未 force 时应跳过已上传与已知缺失', () => {
    expect(planSoundsUpload(CATALOG, manifest, { force: false }).map((e) => e.key)).toEqual([
      'sound/test/c',
    ]);
  });

  it('当 force 时应全量重传', () => {
    expect(planSoundsUpload(CATALOG, manifest, { force: true }).map((e) => e.key)).toEqual([
      'sound/test/a',
      'sound/test/b',
      'sound/test/c',
    ]);
  });

  it('当带 limit 时应只截断待传列表', () => {
    expect(
      planSoundsUpload(CATALOG, emptySoundsManifest(), { force: false, limit: 2 }).map(
        (e) => e.key,
      ),
    ).toEqual(['sound/test/a', 'sound/test/b']);
  });
});

describe('runSoundsUpload', () => {
  const files = {
    'Sound\\Test\\a.wav': Buffer.from('wav-a'),
    'Sound\\Test\\b.wav': Buffer.from('wav-b'),
  };

  it('当 COS 为空时应全量转码上传并写入 manifest', async () => {
    const { uploader, puts } = fakeUploader();
    const source = fakeSource({ ...files, 'Sound\\Test\\c.wav': Buffer.from('wav-c') });
    const summary = await run({
      catalog: CATALOG,
      source,
      transcoder: fakeTranscoder(),
      uploader,
    });

    expect(summary).toMatchObject({
      listed: 3,
      planned: 3,
      uploaded: 3,
      skipped: 0,
      missing: 0,
      failed: 0,
    });
    const soundPuts = puts.filter((put) => put.key !== MANIFEST_KEY);
    expect(soundPuts.map((put) => put.key)).toEqual([
      soundObjectKey(PREFIX, 'sound/test/a'),
      soundObjectKey(PREFIX, 'sound/test/b'),
      soundObjectKey(PREFIX, 'sound/test/c'),
    ]);
    for (const put of soundPuts) {
      expect(put.metadata).toEqual({
        contentType: 'audio/ogg',
        cacheControl: 'public, max-age=31536000, immutable',
      });
    }
    const manifestPut = puts.find((put) => put.key === MANIFEST_KEY);
    expect(manifestPut?.metadata).toEqual({
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'no-cache',
    });
    const manifest = parseSoundsManifest(manifestPut!.body.toString('utf8'));
    expect(manifest.sounds).toEqual(['sound/test/a', 'sound/test/b', 'sound/test/c']);
    expect(manifest.missing).toEqual([]);
    expect(summary.bytes).toBeGreaterThan(0);
  });

  it('当 MPQ 中全部候选路径都读不到时应记入 manifest.missing', async () => {
    const { uploader, puts } = fakeUploader();
    const summary = await run({
      catalog: CATALOG,
      source: fakeSource(files),
      transcoder: fakeTranscoder(),
      uploader,
    });

    expect(summary).toMatchObject({ listed: 3, planned: 3, uploaded: 2, missing: 1, failed: 0 });
    const manifest = parseSoundsManifest(
      puts.find((put) => put.key === MANIFEST_KEY)!.body.toString('utf8'),
    );
    expect(manifest.missing).toEqual(['sound/test/c']);
  });

  it('当同键存在多候选路径时应选择 MPQ 中可读的那个转码', async () => {
    const catalog: SoundCatalogEntry[] = [
      { key: 'sound/test/x', paths: ['Sound\\Test\\x.wav', 'Sound\\Test\\x.mp3'] },
    ];
    const { uploader } = fakeUploader();
    const transcoder = fakeTranscoder();
    const summary = await run({
      catalog,
      source: fakeSource({ 'Sound\\Test\\x.mp3': Buffer.from('mp3-x') }),
      transcoder,
      uploader,
    });

    expect(summary.uploaded).toBe(1);
    expect(transcoder.calls).toEqual([{ path: 'Sound\\Test\\x.mp3', input: Buffer.from('mp3-x') }]);
  });

  it('当 manifest 已有记录时应只补传剩余键', async () => {
    const manifest: SoundsManifest = {
      version: 1,
      updatedAt: '2026-12-16T00:00:00.000Z',
      sounds: ['sound/test/a'],
      missing: ['sound/test/b'],
    };
    const { uploader } = fakeUploader({ [MANIFEST_KEY]: manifestBuffer(manifest) });
    const summary = await run({
      catalog: CATALOG,
      source: fakeSource({ ...files, 'Sound\\Test\\c.wav': Buffer.from('wav-c') }),
      transcoder: fakeTranscoder(),
      uploader,
    });

    expect(summary).toMatchObject({ listed: 3, planned: 1, uploaded: 1, skipped: 2 });
  });

  it('当 force 时应忽略 manifest 记录全量重传', async () => {
    const manifest: SoundsManifest = {
      version: 1,
      updatedAt: '2026-12-16T00:00:00.000Z',
      sounds: ['sound/test/a', 'sound/test/b', 'sound/test/c'],
      missing: [],
    };
    const { uploader } = fakeUploader({ [MANIFEST_KEY]: manifestBuffer(manifest) });
    const summary = await run({
      catalog: CATALOG,
      source: fakeSource({ ...files, 'Sound\\Test\\c.wav': Buffer.from('wav-c') }),
      transcoder: fakeTranscoder(),
      uploader,
      force: true,
    });

    expect(summary).toMatchObject({ listed: 3, planned: 3, uploaded: 3, skipped: 0 });
  });

  it('当带 limit 时应只处理前 N 个待传键', async () => {
    const { uploader } = fakeUploader();
    const summary = await run({
      catalog: CATALOG,
      source: fakeSource({ ...files, 'Sound\\Test\\c.wav': Buffer.from('wav-c') }),
      transcoder: fakeTranscoder(),
      uploader,
      limit: 1,
    });

    expect(summary).toMatchObject({ listed: 3, planned: 1, uploaded: 1, skipped: 0 });
  });

  it('当转码或 COS 上传失败时应计入 failed 且不写入 manifest', async () => {
    const { uploader } = fakeUploader({}, soundObjectKey(PREFIX, 'sound/test/c'));
    const source = fakeSource({ ...files, 'Sound\\Test\\c.wav': Buffer.from('wav-c') });
    const summary = await run({
      catalog: CATALOG,
      source,
      transcoder: fakeTranscoder({ failPathPart: 'b.wav' }),
      uploader,
    });

    expect(summary).toMatchObject({ uploaded: 1, missing: 0, failed: 2 });
    expect([...summary.failedSamples].sort()).toEqual(['sound/test/b', 'sound/test/c']);
    const manifest = parseSoundsManifest((await uploader.get(MANIFEST_KEY))!.toString('utf8'));
    expect(manifest.sounds).toEqual(['sound/test/a']);
    expect(manifest.missing).toEqual([]);
  });

  it('当 MPQ 读取抛错时应计入 failed 而不标记缺失', async () => {
    const { uploader } = fakeUploader();
    const summary = await run({
      catalog: CATALOG,
      source: fakeSource(files, 'Sound\\Test\\a.wav'),
      transcoder: fakeTranscoder(),
      uploader,
    });

    expect(summary).toMatchObject({ uploaded: 1, missing: 1, failed: 1 });
    expect(summary.failedSamples).toEqual(['sound/test/a']);
  });
});
