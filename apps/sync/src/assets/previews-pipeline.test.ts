import type { Logger } from 'pino';
import pino from 'pino';
import { describe, expect, it } from 'vitest';

import type { ObjectMetadata, Uploader } from './cos-uploader.js';
import {
  applyPreviewResults,
  buildPreviewCatalog,
  emptyPreviewsManifest,
  parsePreviewsManifest,
  planPreviewsUpload,
  previewObjectKey,
  previewsManifestObjectKey,
  runPreviewsUpload,
  serializePreviewsManifest,
  type PreviewCatalogEntry,
  type PreviewImageFetcher,
  type PreviewsManifest,
  type RunPreviewsUploadOptions,
} from './previews-pipeline.js';

const log: Logger = pino({ level: 'silent' });
const PREFIX = 'wowdb';
const MANIFEST_KEY = previewsManifestObjectKey(PREFIX);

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

function fakeSource(files: Record<string, Buffer>, failPath?: string): PreviewImageFetcher {
  return {
    async fetchImage(relativePath) {
      if (relativePath === failPath) throw new Error(`抓取失败 ${relativePath}`);
      return files[relativePath] ?? 'missing';
    },
  };
}

function manifestBuffer(manifest: PreviewsManifest): Buffer {
  return Buffer.from(serializePreviewsManifest(manifest));
}

const CATALOG = buildPreviewCatalog([
  {
    imageKey: 'mount/bbbbbbbbbbbbbbbbbbbb.png',
    sourcePath: 'sources/mounts/foo/b.png',
    mediaType: 'image/png',
  },
  {
    imageKey: 'mount/aaaaaaaaaaaaaaaaaaaa.gif',
    sourcePath: 'sources/mounts/foo/a.gif',
    mediaType: 'image/gif',
  },
  {
    imageKey: 'mount/aaaaaaaaaaaaaaaaaaaa.gif',
    sourcePath: 'sources/mounts/bar/a-copy.gif',
    mediaType: 'image/gif',
  },
]);

const FILES: Record<string, Buffer> = {
  'sources/mounts/foo/a.gif': Buffer.from('gif-a'),
  'sources/mounts/foo/b.png': Buffer.from('png-b'),
};

async function run(
  overrides: Partial<RunPreviewsUploadOptions> & Pick<RunPreviewsUploadOptions, 'uploader'>,
): Promise<ReturnType<typeof runPreviewsUpload>> {
  return runPreviewsUpload({
    keyPrefix: PREFIX,
    log,
    catalog: CATALOG,
    source: fakeSource(FILES),
    ...overrides,
  });
}

describe('buildPreviewCatalog', () => {
  it('当多个实体共享同一图片时应按 image_key 去重并升序，保留先出现的 source_path', () => {
    expect(CATALOG).toEqual([
      {
        key: 'mount/aaaaaaaaaaaaaaaaaaaa.gif',
        sourcePath: 'sources/mounts/foo/a.gif',
        mediaType: 'image/gif',
      },
      {
        key: 'mount/bbbbbbbbbbbbbbbbbbbb.png',
        sourcePath: 'sources/mounts/foo/b.png',
        mediaType: 'image/png',
      },
    ]);
  });
});

describe('previews manifest', () => {
  it('当 manifest 合法时应能解析', () => {
    const manifest: PreviewsManifest = {
      version: 1,
      updatedAt: '2026-12-17T00:00:00.000Z',
      previews: ['mount/a.png'],
      missing: ['npc/b.png'],
    };
    expect(parsePreviewsManifest(serializePreviewsManifest(manifest))).toEqual(manifest);
  });

  it('当 manifest 不是合法 JSON 时应抛错', () => {
    expect(() => parsePreviewsManifest('{not json')).toThrow(
      'previews-manifest.json 不是合法 JSON',
    );
  });

  it('当 manifest 结构不符时应抛错', () => {
    expect(() => parsePreviewsManifest(JSON.stringify({ version: 2 }))).toThrow(
      'previews-manifest.json 格式不符',
    );
  });

  it('当合并结果时应去重并排序', () => {
    const merged = applyPreviewResults(
      { ...emptyPreviewsManifest(), previews: ['mount/b.png'] },
      { uploaded: ['mount/a.png', 'mount/b.png'], missing: ['npc/z.png'] },
      '2026-12-17T00:00:00.000Z',
    );
    expect(merged.previews).toEqual(['mount/a.png', 'mount/b.png']);
    expect(merged.missing).toEqual(['npc/z.png']);
  });
});

describe('planPreviewsUpload', () => {
  const manifest: PreviewsManifest = {
    ...emptyPreviewsManifest(),
    previews: ['mount/aaaaaaaaaaaaaaaaaaaa.gif'],
    missing: ['mount/bbbbbbbbbbbbbbbbbbbb.png'],
  };

  it('当未 force 时应跳过已上传与已知缺失', () => {
    expect(planPreviewsUpload(CATALOG, manifest, { force: false })).toEqual([]);
  });

  it('当 force 时应全量重传', () => {
    expect(planPreviewsUpload(CATALOG, manifest, { force: true })).toHaveLength(2);
  });

  it('当带 limit 时应只截断待传列表', () => {
    expect(
      planPreviewsUpload(CATALOG, emptyPreviewsManifest(), { force: false, limit: 1 }).map(
        (entry: PreviewCatalogEntry) => entry.key,
      ),
    ).toEqual(['mount/aaaaaaaaaaaaaaaaaaaa.gif']);
  });
});

describe('runPreviewsUpload', () => {
  it('当 COS 为空时应全量上传并写入 manifest', async () => {
    const { uploader, puts } = fakeUploader();
    const summary = await run({ uploader });

    expect(summary).toMatchObject({
      listed: 2,
      planned: 2,
      uploaded: 2,
      skipped: 0,
      missing: 0,
      failed: 0,
    });
    const previewPuts = puts.filter((put) => put.key !== MANIFEST_KEY);
    expect(previewPuts.map((put) => put.key)).toEqual(
      CATALOG.map((entry) => previewObjectKey(PREFIX, entry.key)),
    );
    expect(previewPuts[0]?.metadata).toEqual({
      contentType: 'image/gif',
      cacheControl: 'public, max-age=86400',
    });
    const manifestPut = puts.find((put) => put.key === MANIFEST_KEY);
    expect(manifestPut?.metadata).toEqual({
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'no-cache',
    });
    const manifest = parsePreviewsManifest(manifestPut!.body.toString('utf8'));
    expect(manifest.previews).toEqual(CATALOG.map((entry) => entry.key));
    expect(manifest.missing).toEqual([]);
    expect(summary.bytes).toBeGreaterThan(0);
  });

  it('当源端返回 missing 时应记入 manifest.missing', async () => {
    const { uploader, puts } = fakeUploader();
    const files = { ...FILES };
    delete files['sources/mounts/foo/b.png'];
    const summary = await run({ uploader, source: fakeSource(files) });

    expect(summary).toMatchObject({ listed: 2, planned: 2, uploaded: 1, missing: 1, failed: 0 });
    const manifest = parsePreviewsManifest(
      puts.find((put) => put.key === MANIFEST_KEY)!.body.toString('utf8'),
    );
    expect(manifest.missing).toEqual(['mount/bbbbbbbbbbbbbbbbbbbb.png']);
  });

  it('当 manifest 已有记录时应只补传剩余键', async () => {
    const manifest: PreviewsManifest = {
      version: 1,
      updatedAt: '2026-12-16T00:00:00.000Z',
      previews: ['mount/aaaaaaaaaaaaaaaaaaaa.gif'],
      missing: [],
    };
    const { uploader } = fakeUploader({ [MANIFEST_KEY]: manifestBuffer(manifest) });
    const summary = await run({ uploader });

    expect(summary).toMatchObject({ listed: 2, planned: 1, uploaded: 1, skipped: 1 });
  });

  it('当 force 时应忽略 manifest 记录全量重传', async () => {
    const manifest: PreviewsManifest = {
      version: 1,
      updatedAt: '2026-12-16T00:00:00.000Z',
      previews: CATALOG.map((entry) => entry.key),
      missing: [],
    };
    const { uploader } = fakeUploader({ [MANIFEST_KEY]: manifestBuffer(manifest) });
    const summary = await run({ uploader, force: true });

    expect(summary).toMatchObject({ listed: 2, planned: 2, uploaded: 2, skipped: 0 });
  });

  it('当带 limit 时应只处理前 N 个待传键', async () => {
    const { uploader } = fakeUploader();
    const summary = await run({ uploader, limit: 1 });

    expect(summary).toMatchObject({ listed: 2, planned: 1, uploaded: 1, skipped: 0 });
  });

  it('当 COS 上传失败时应计入 failed 且不写入 manifest', async () => {
    const failKey = 'mount/bbbbbbbbbbbbbbbbbbbb.png';
    const { uploader } = fakeUploader({}, previewObjectKey(PREFIX, failKey));
    const summary = await run({ uploader });

    expect(summary).toMatchObject({ uploaded: 1, missing: 0, failed: 1 });
    expect(summary.failedSamples).toEqual([failKey]);
    const manifest = parsePreviewsManifest((await uploader.get(MANIFEST_KEY))!.toString('utf8'));
    expect(manifest.previews).toEqual(['mount/aaaaaaaaaaaaaaaaaaaa.gif']);
    expect(manifest.missing).toEqual([]);
  });

  it('当源端抓取抛错时应计入 failed 而不标记缺失', async () => {
    const failPath = 'sources/mounts/foo/b.png';
    const { uploader } = fakeUploader();
    const summary = await run({ uploader, source: fakeSource(FILES, failPath) });

    expect(summary).toMatchObject({ uploaded: 1, missing: 0, failed: 1 });
    expect(summary.failedSamples).toEqual(['mount/bbbbbbbbbbbbbbbbbbbb.png']);
  });
});
