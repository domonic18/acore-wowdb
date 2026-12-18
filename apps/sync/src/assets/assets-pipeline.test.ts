import pino from 'pino';
import { describe, expect, it } from 'vitest';

import { UnauthorizedError } from './acore-res-client.js';
import { runAssetsUpload, type RunAssetsUploadOptions } from './assets-pipeline.js';
import type { ObjectMetadata, Uploader } from './cos-uploader.js';
import type { IconSource } from './icon-source.js';
import { parseManifest, serializeManifest, type Manifest } from './manifest.js';

const log = pino({ level: 'silent' });
const PREFIX = 'wowdb';

function webp(seed: number): Buffer {
  return Buffer.from([0x52, 0x49, 0x46, 0x46, seed]);
}

interface PutRecord {
  readonly key: string;
  readonly body: Buffer;
  readonly metadata: ObjectMetadata;
}

/** 内存版 COS：objects 模拟已存在的对象，puts 记录本轮写入；failKey 指定的键写入抛错 */
function fakeUploader(
  initial: Record<string, Buffer> = {},
  failKey?: string,
): {
  uploader: Uploader;
  puts: PutRecord[];
} {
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

function fakeSource(
  icons: Record<string, Buffer | 'missing'>,
  behavior: { rejectUntilLogin?: boolean } = {},
): IconSource & { logins: number } {
  let loggedIn = !behavior.rejectUntilLogin;
  const source = {
    logins: 0,
    async login() {
      source.logins += 1;
      loggedIn = true;
      return 'token';
    },
    async listIcons() {
      if (!loggedIn) throw new UnauthorizedError('GET /api/preview/icons');
      return Object.keys(icons);
    },
    async fetchIcon(name: string) {
      if (!loggedIn) throw new UnauthorizedError(`GET /api/preview/icon/${name}`);
      return icons[name] ?? 'missing';
    },
  };
  return source;
}

function manifestBuffer(manifest: Manifest): Buffer {
  return Buffer.from(serializeManifest(manifest));
}

async function run(
  overrides: Partial<RunAssetsUploadOptions> & Pick<RunAssetsUploadOptions, 'source' | 'uploader'>,
): ReturnType<typeof runAssetsUpload> {
  return runAssetsUpload({ keyPrefix: PREFIX, log, ...overrides });
}

describe('runAssetsUpload', () => {
  it('当 COS 为空时应全量上传并写入 manifest', async () => {
    const { uploader, puts } = fakeUploader();
    const summary = await run({
      uploader,
      source: fakeSource({ a: webp(1), b: webp(2), c: webp(3) }),
    });

    expect(summary).toMatchObject({
      listed: 3,
      planned: 3,
      uploaded: 3,
      skipped: 0,
      missing: 0,
      failed: 0,
      bytes: 15,
    });
    expect(summary.failedSamples).toEqual([]);
    const iconPuts = puts.filter((put) => put.key !== 'wowdb/assets-manifest.json');
    expect(iconPuts.map((put) => put.key)).toEqual([
      'wowdb/icons/a.webp',
      'wowdb/icons/b.webp',
      'wowdb/icons/c.webp',
    ]);
    for (const put of iconPuts) {
      expect(put.metadata).toEqual({
        contentType: 'image/webp',
        cacheControl: 'public, max-age=31536000, immutable',
      });
    }
    const manifestPut = puts.find((put) => put.key === 'wowdb/assets-manifest.json');
    expect(manifestPut?.metadata).toEqual({
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'no-cache',
    });
    const manifest = parseManifest(manifestPut!.body.toString('utf8'));
    expect(manifest.icons).toEqual(['a', 'b', 'c']);
    expect(manifest.missing).toEqual([]);
    expect(Date.parse(manifest.updatedAt)).not.toBeNaN();
  });

  it('当 manifest 已含部分图标时应只上传增量且不丢旧记录', async () => {
    const existing = {
      [`${PREFIX}/assets-manifest.json`]: manifestBuffer({
        version: 1,
        updatedAt: '2026-12-17T00:00:00.000Z',
        icons: ['a'],
        missing: [],
      }),
    };
    const { uploader, puts } = fakeUploader(existing);

    const summary = await run({
      uploader,
      source: fakeSource({ a: webp(1), b: webp(2), c: webp(3) }),
    });

    expect(summary).toMatchObject({ listed: 3, planned: 2, uploaded: 2, skipped: 1, failed: 0 });
    expect(puts.filter((put) => put.key.endsWith('.webp')).map((put) => put.key)).toEqual([
      'wowdb/icons/b.webp',
      'wowdb/icons/c.webp',
    ]);
    const manifest = parseManifest(puts.at(-1)!.body.toString('utf8'));
    expect(manifest.icons).toEqual(['a', 'b', 'c']);
  });

  it('当源端 404 时应记入 missing、不上传且下一轮不再重试', async () => {
    const store: Record<string, Buffer> = {};
    const { uploader, puts } = fakeUploader(store);
    const source = fakeSource({ a: webp(1), b: 'missing', c: webp(3) });

    const first = await run({ uploader, source });
    expect(first).toMatchObject({ uploaded: 2, missing: 1, failed: 0 });
    expect(puts.some((put) => put.key === 'wowdb/icons/b.webp')).toBe(false);
    store['wowdb/assets-manifest.json'] = puts.at(-1)!.body;
    expect(parseManifest(store['wowdb/assets-manifest.json']!.toString('utf8')).missing).toEqual([
      'b',
    ]);

    const { uploader: secondUploader, puts: secondPuts } = fakeUploader(store);
    const second = await run({ uploader: secondUploader, source });
    expect(second).toMatchObject({ listed: 3, planned: 0, uploaded: 0, skipped: 3, missing: 0 });
    expect(secondPuts).toHaveLength(0);
  });

  it('当 COS 写入失败时应计入 failed、保留失败样本且 manifest 只含成功项', async () => {
    const { uploader, puts } = fakeUploader({}, 'wowdb/icons/c.webp');

    const summary = await run({
      uploader,
      source: fakeSource({ a: webp(1), b: webp(2), c: webp(3) }),
    });

    expect(summary).toMatchObject({ uploaded: 2, failed: 1 });
    expect(summary.failedSamples).toEqual(['c']);
    const manifest = parseManifest(puts.at(-1)!.body.toString('utf8'));
    expect(manifest.icons).toEqual(['a', 'b']);
    expect(manifest.missing).toEqual([]);
  });

  it('当带 --limit 时应只上传截断后的计划', async () => {
    const { uploader, puts } = fakeUploader();

    const summary = await run({
      uploader,
      source: fakeSource({ a: webp(1), b: webp(2), c: webp(3) }),
      limit: 2,
    });

    expect(summary).toMatchObject({ listed: 3, planned: 2, uploaded: 2, skipped: 0 });
    expect(puts.filter((put) => put.key.endsWith('.webp')).map((put) => put.key)).toEqual([
      'wowdb/icons/a.webp',
      'wowdb/icons/b.webp',
    ]);
  });

  it('当 force 时应无视 manifest 全量重传并重查缺失项', async () => {
    const existing = {
      [`${PREFIX}/assets-manifest.json`]: manifestBuffer({
        version: 1,
        updatedAt: '2026-12-17T00:00:00.000Z',
        icons: ['a', 'b'],
        missing: ['c'],
      }),
    };
    const { uploader, puts } = fakeUploader(existing);

    const summary = await run({
      uploader,
      source: fakeSource({ a: webp(1), b: webp(2), c: webp(3) }),
      force: true,
    });

    expect(summary).toMatchObject({ listed: 3, planned: 3, uploaded: 3, skipped: 0 });
    expect(puts.filter((put) => put.key.endsWith('.webp'))).toHaveLength(3);
  });

  it('当令牌中途失效时应只重登一次并补传成功', async () => {
    let loggedIn = false;
    let logins = 0;
    const names = ['a', 'b', 'c', 'd', 'e'];
    const source: IconSource = {
      async login() {
        logins += 1;
        loggedIn = true;
        return 'token';
      },
      async listIcons() {
        if (!loggedIn) throw new UnauthorizedError('GET /api/preview/icons');
        return names;
      },
      // 首次登录后的第一批请求仍被拒（模拟服务端重启），重登后恢复
      async fetchIcon(name: string) {
        if (logins < 2) {
          loggedIn = false;
          throw new UnauthorizedError(`GET /api/preview/icon/${name}`);
        }
        return webp(1);
      },
    };
    const { uploader, puts } = fakeUploader();

    const summary = await run({ uploader, source, concurrency: 4 });

    expect(summary).toMatchObject({ uploaded: 5, failed: 0 });
    expect(logins).toBe(2);
    expect(puts.filter((put) => put.key.endsWith('.webp'))).toHaveLength(5);
  });

  it('当清单接口 401 时应重登后重试清单请求', async () => {
    let logins = 0;
    let loggedIn = false;
    const source: IconSource = {
      async login() {
        logins += 1;
        loggedIn = logins >= 2;
        return 'token';
      },
      async listIcons() {
        if (!loggedIn) throw new UnauthorizedError('GET /api/preview/icons');
        return ['a'];
      },
      async fetchIcon() {
        return webp(1);
      },
    };
    const { uploader } = fakeUploader();

    const summary = await run({ uploader, source });
    expect(summary).toMatchObject({ listed: 1, uploaded: 1 });
    expect(logins).toBe(2);
  });

  it('当登录本身失败时应整轮失败而不重试', async () => {
    const source: IconSource = {
      async login() {
        throw new Error('login wowdb-sync → HTTP 401');
      },
      async listIcons() {
        return ['a'];
      },
      async fetchIcon() {
        return webp(1);
      },
    };
    const { uploader, puts } = fakeUploader();

    await expect(run({ uploader, source })).rejects.toThrow(/HTTP 401/);
    expect(puts).toHaveLength(0);
  });

  it('当上传超过批次阈值时应分批写回 manifest 且最终清单完整', async () => {
    const count = 1001;
    const icons = Object.fromEntries(
      Array.from({ length: count }, (_, index) => [
        `icon_${String(index).padStart(4, '0')}`,
        webp(1),
      ]),
    );
    const { uploader, puts } = fakeUploader();

    const summary = await run({
      uploader,
      source: fakeSource(icons),
      concurrency: 8,
      manifestFlushEvery: 500,
    });

    expect(summary.uploaded).toBe(count);
    const manifestPuts = puts.filter((put) => put.key === 'wowdb/assets-manifest.json');
    expect(manifestPuts.length).toBeGreaterThanOrEqual(3);
    expect(manifestPuts[0]!.body.byteLength).toBeLessThan(manifestPuts[1]!.body.byteLength);
    const final = parseManifest(manifestPuts.at(-1)!.body.toString('utf8'));
    expect(final.icons).toHaveLength(count);
  });

  it('当中途写回 manifest 失败时应保留脏标记并在收尾写回重试持久化', async () => {
    let manifestAttempts = 0;
    const puts: PutRecord[] = [];
    const store: Record<string, Buffer> = {};
    const uploader: Uploader = {
      async put(key, body, metadata) {
        if (key === 'wowdb/assets-manifest.json') {
          manifestAttempts += 1;
          if (manifestAttempts === 1) throw new Error('manifest 503');
        }
        store[key] = body;
        puts.push({ key, body, metadata });
      },
      async get(key) {
        return store[key] ?? null;
      },
    };

    const summary = await run({
      uploader,
      source: fakeSource({ a: webp(1) }),
      concurrency: 1,
      manifestFlushEvery: 1,
    });

    expect(summary).toMatchObject({ uploaded: 1, failed: 0 });
    expect(manifestAttempts).toBe(2);
    const manifestPut = puts.find((put) => put.key === 'wowdb/assets-manifest.json');
    expect(parseManifest(manifestPut!.body.toString('utf8')).icons).toEqual(['a']);
  });

  it('当 manifest 为损坏 JSON 时应抛错而不盲目重传', async () => {
    const existing = { [`${PREFIX}/assets-manifest.json`]: Buffer.from('{') };
    const { uploader, puts } = fakeUploader(existing);

    await expect(run({ uploader, source: fakeSource({ a: webp(1) }) })).rejects.toThrow(
      /assets-manifest\.json/,
    );
    expect(puts).toHaveLength(0);
  });
});
