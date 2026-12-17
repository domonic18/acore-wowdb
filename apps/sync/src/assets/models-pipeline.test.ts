import type { Logger } from 'pino';
import pino from 'pino';
import { describe, expect, it } from 'vitest';

import type { ObjectMetadata, Uploader } from './cos-uploader.js';
import {
  applyModelResults,
  buildModelCatalog,
  emptyModelsManifest,
  modelObjectKey,
  modelsManifestObjectKey,
  parseModelsManifest,
  planModelsUpload,
  runModelsUpload,
  serializeModelsManifest,
  type ModelObjectSource,
  type ModelsManifest,
  type RunModelsUploadOptions,
} from './models-pipeline.js';

const log: Logger = pino({ level: 'silent' });
const PREFIX = 'wowdb';
const MANIFEST_KEY = modelsManifestObjectKey(PREFIX);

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

function fakeSource(files: Record<string, Buffer>, failKey?: string): ModelObjectSource {
  return {
    async readFile(key) {
      if (key === failKey) throw new Error(`MPQ 读取失败 ${key}`);
      return files[key] ?? null;
    },
  };
}

function manifestBuffer(manifest: ModelsManifest): Buffer {
  return Buffer.from(serializeModelsManifest(manifest));
}

async function run(
  overrides: Partial<RunModelsUploadOptions> & Pick<RunModelsUploadOptions, 'uploader'>,
): Promise<ReturnType<typeof runModelsUpload>> {
  return runModelsUpload({
    keyPrefix: PREFIX,
    log,
    catalog: CATALOG,
    source: fakeSource(FILES),
    ...overrides,
  });
}

const CATALOG = buildModelCatalog([
  {
    m2Key: 'item/objectcomponents/weapon/sword',
    skinKey: 'item/objectcomponents/weapon/sword00',
    textures: [{ key: 'item/objectcomponents/weapon/sword_tex' }],
  },
  {
    m2Key: 'creature/bear/bear',
    skinKey: 'creature/bear/bear00',
    textures: [],
  },
]);

const FILES: Record<string, Buffer> = {
  'item/objectcomponents/weapon/sword.m2': Buffer.from('m2-sword'),
  'item/objectcomponents/weapon/sword00.skin': Buffer.from('skin-sword'),
  'item/objectcomponents/weapon/sword_tex.blp': Buffer.from('blp-sword'),
  'creature/bear/bear.m2': Buffer.from('m2-bear'),
  'creature/bear/bear00.skin': Buffer.from('skin-bear'),
};

describe('buildModelCatalog', () => {
  it('当多个模型共享纹理时应去重并按对象键升序排列', () => {
    const catalog = buildModelCatalog([
      { m2Key: 'creature/b/b', skinKey: 'creature/b/b00', textures: [{ key: 'shared/tex' }] },
      {
        m2Key: 'item/a/a',
        skinKey: 'item/a/a00',
        textures: [{ key: 'shared/tex' }, { key: 'item/a/a_tex' }],
      },
    ]);
    expect(catalog).toEqual([
      'creature/b/b.m2',
      'creature/b/b00.skin',
      'item/a/a.m2',
      'item/a/a00.skin',
      'item/a/a_tex.blp',
      'shared/tex.blp',
    ]);
  });
});

describe('models manifest', () => {
  it('当 manifest 合法时应能解析', () => {
    const manifest: ModelsManifest = {
      version: 1,
      updatedAt: '2026-12-17T00:00:00.000Z',
      models: ['creature/b', 'creature/b.blp'],
      missing: ['x/y.m2'],
    };
    expect(parseModelsManifest(serializeModelsManifest(manifest))).toEqual(manifest);
  });

  it('当 manifest 不是合法 JSON 时应抛错', () => {
    expect(() => parseModelsManifest('{not json')).toThrow('models-manifest.json 不是合法 JSON');
  });

  it('当 manifest 结构不符时应抛错', () => {
    expect(() => parseModelsManifest(JSON.stringify({ version: 2 }))).toThrow(
      'models-manifest.json 格式不符',
    );
  });

  it('当合并结果时应去重并排序', () => {
    const merged = applyModelResults(
      { ...emptyModelsManifest(), models: ['item/b.m2'] },
      { uploaded: ['item/a.m2', 'item/b.m2'], missing: ['item/z.m2'] },
      '2026-12-17T00:00:00.000Z',
    );
    expect(merged.models).toEqual(['item/a.m2', 'item/b.m2']);
    expect(merged.missing).toEqual(['item/z.m2']);
  });
});

describe('planModelsUpload', () => {
  const manifest: ModelsManifest = {
    ...emptyModelsManifest(),
    models: ['creature/bear/bear.m2'],
    missing: ['creature/bear/bear00.skin'],
  };

  it('当未 force 时应跳过已上传与已知缺失', () => {
    expect(planModelsUpload(CATALOG, manifest, { force: false })).toEqual([
      'item/objectcomponents/weapon/sword.m2',
      'item/objectcomponents/weapon/sword00.skin',
      'item/objectcomponents/weapon/sword_tex.blp',
    ]);
  });

  it('当 force 时应全量重传', () => {
    expect(planModelsUpload(CATALOG, manifest, { force: true })).toEqual(CATALOG);
  });

  it('当带 limit 时应只截断待传列表', () => {
    expect(planModelsUpload(CATALOG, emptyModelsManifest(), { force: false, limit: 2 })).toEqual([
      'creature/bear/bear.m2',
      'creature/bear/bear00.skin',
    ]);
  });
});

describe('runModelsUpload', () => {
  it('当 COS 为空时应全量上传并写入 manifest', async () => {
    const { uploader, puts } = fakeUploader();
    const summary = await run({ uploader });

    expect(summary).toMatchObject({
      listed: 5,
      planned: 5,
      uploaded: 5,
      skipped: 0,
      missing: 0,
      failed: 0,
    });
    const modelPuts = puts.filter((put) => put.key !== MANIFEST_KEY);
    expect(modelPuts.map((put) => put.key)).toEqual(
      CATALOG.map((key) => modelObjectKey(PREFIX, key)),
    );
    for (const put of modelPuts) {
      expect(put.metadata).toEqual({
        contentType: 'application/octet-stream',
        cacheControl: 'public, max-age=31536000, immutable',
      });
    }
    const manifestPut = puts.find((put) => put.key === MANIFEST_KEY);
    expect(manifestPut?.metadata).toEqual({
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'no-cache',
    });
    const manifest = parseModelsManifest(manifestPut!.body.toString('utf8'));
    expect(manifest.models).toEqual(CATALOG);
    expect(manifest.missing).toEqual([]);
    expect(summary.bytes).toBeGreaterThan(0);
  });

  it('当 MPQ 中读不到文件时应记入 manifest.missing', async () => {
    const { uploader, puts } = fakeUploader();
    const files = { ...FILES };
    delete files['creature/bear/bear00.skin'];
    const summary = await run({ uploader, source: fakeSource(files) });

    expect(summary).toMatchObject({ listed: 5, planned: 5, uploaded: 4, missing: 1, failed: 0 });
    const manifest = parseModelsManifest(
      puts.find((put) => put.key === MANIFEST_KEY)!.body.toString('utf8'),
    );
    expect(manifest.missing).toEqual(['creature/bear/bear00.skin']);
  });

  it('当 manifest 已有记录时应只补传剩余键', async () => {
    const manifest: ModelsManifest = {
      version: 1,
      updatedAt: '2026-12-16T00:00:00.000Z',
      models: ['creature/bear/bear.m2'],
      missing: ['creature/bear/bear00.skin'],
    };
    const { uploader } = fakeUploader({ [MANIFEST_KEY]: manifestBuffer(manifest) });
    const summary = await run({ uploader });

    expect(summary).toMatchObject({ listed: 5, planned: 3, uploaded: 3, skipped: 2 });
  });

  it('当 force 时应忽略 manifest 记录全量重传', async () => {
    const manifest: ModelsManifest = {
      version: 1,
      updatedAt: '2026-12-16T00:00:00.000Z',
      models: CATALOG,
      missing: [],
    };
    const { uploader } = fakeUploader({ [MANIFEST_KEY]: manifestBuffer(manifest) });
    const summary = await run({ uploader, force: true });

    expect(summary).toMatchObject({ listed: 5, planned: 5, uploaded: 5, skipped: 0 });
  });

  it('当带 limit 时应只处理前 N 个待传键', async () => {
    const { uploader } = fakeUploader();
    const summary = await run({ uploader, limit: 2 });

    expect(summary).toMatchObject({ listed: 5, planned: 2, uploaded: 2, skipped: 0 });
  });

  it('当 COS 上传失败时应计入 failed 且不写入 manifest', async () => {
    const failKey = 'item/objectcomponents/weapon/sword00.skin';
    const { uploader } = fakeUploader({}, modelObjectKey(PREFIX, failKey));
    const summary = await run({ uploader });

    expect(summary).toMatchObject({ uploaded: 4, missing: 0, failed: 1 });
    expect(summary.failedSamples).toEqual([failKey]);
    const manifest = parseModelsManifest((await uploader.get(MANIFEST_KEY))!.toString('utf8'));
    expect(manifest.models).toEqual(CATALOG.filter((key) => key !== failKey));
    expect(manifest.missing).toEqual([]);
  });

  it('当 MPQ 读取抛错时应计入 failed 而不标记缺失', async () => {
    const failKey = 'creature/bear/bear.m2';
    const { uploader } = fakeUploader();
    const summary = await run({ uploader, source: fakeSource(FILES, failKey) });

    expect(summary).toMatchObject({ uploaded: 4, missing: 0, failed: 1 });
    expect(summary.failedSamples).toEqual([failKey]);
  });
});
