import { describe, expect, it } from 'vitest';

import { UnauthorizedError, type FetchFn } from './acore-res-client.js';
import {
  assertPreviewPath,
  createPreviewSource,
  previewFilePath,
  type PreviewSourceOptions,
} from './preview-source.js';

const BASE_URL = 'http://127.0.0.1:8000/';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]);

interface RecordedCall {
  readonly url: string;
  readonly method: string;
  readonly authorization: string | null;
  readonly body: string;
}

type Route = (url: URL, call: RecordedCall) => Response;

/** 按「解码后的 pathname」分发的假 fetch：路由函数能读 query 与调用序号 */
function fakeFetch(routes: Record<string, Route>): {
  fetchFn: FetchFn;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const fetchFn: FetchFn = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const call: RecordedCall = {
      url: url.toString(),
      method: init?.method ?? 'GET',
      authorization: new Headers(init?.headers).get('authorization'),
      body: init?.body === undefined ? '' : String(init.body),
    };
    calls.push(call);
    const route = routes[decodeURIComponent(url.pathname)];
    if (!route) return new Response('unexpected ' + url.pathname, { status: 500 });
    return route(url, call);
  };
  return { fetchFn, calls };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const loginRoute: Route = () => jsonResponse(200, { token: 'tok-1' });

function optionsWith(
  fetchFn: FetchFn,
  overrides: Partial<PreviewSourceOptions> = {},
): PreviewSourceOptions {
  return {
    baseUrl: BASE_URL,
    username: 'wowdb-sync',
    password: 'secret-pw',
    fetchFn,
    ...overrides,
  };
}

const MOUNT_ITEM = {
  id: 3,
  name: '梦光符文牡鹿',
  model_folder: 'ardenwealdstagmount影叶符文牡鹿',
  official_db: { name: '梦光符文牡鹿' },
  dbc: { spell: { id: 80000 }, item: { id: 0 } },
  db: { item_template: { entry: 91000 }, creature_template: { entry: 9140000 } },
};

describe('createPreviewSource.login', () => {
  it('当账号密码正确时应返回令牌并在请求体里携带凭据', async () => {
    const { fetchFn, calls } = fakeFetch({ '/api/auth/login': loginRoute });
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.login()).resolves.toBe('tok-1');
    expect(calls[0]).toMatchObject({
      url: 'http://127.0.0.1:8000/api/auth/login',
      method: 'POST',
      authorization: null,
    });
    expect(JSON.parse(calls[0]!.body)).toEqual({ username: 'wowdb-sync', password: 'secret-pw' });
  });

  it.each([401, 500])(
    '当登录返回 HTTP %i 时应抛普通错误而非 UnauthorizedError（避免重登死循环）',
    async (status) => {
      const { fetchFn } = fakeFetch({ '/api/auth/login': () => new Response('nope', { status }) });
      const source = createPreviewSource(optionsWith(fetchFn));

      await expect(source.login()).rejects.toThrow(new RegExp(`HTTP ${status}`));
      await expect(source.login()).rejects.not.toBeInstanceOf(UnauthorizedError);
    },
  );
});

describe('createPreviewSource.listResources', () => {
  it('当资源分页时应拉取全部页并归一化目标与名称', async () => {
    const { fetchFn, calls } = fakeFetch({
      '/api/auth/login': loginRoute,
      '/api/resources/mount': (url) => {
        const page = Number(url.searchParams.get('page'));
        if (page === 1) {
          return jsonResponse(200, {
            total: 2,
            page: 1,
            page_size: 100,
            items: [
              MOUNT_ITEM,
              {
                id: 4,
                name: null,
                model_folder: 'CoreHound2熔火恶犬',
                official_db: { name: null },
                dbc: { spell: { id: 80001 }, item: { id: 91001 } },
                db: { item_template: null, creature_template: { entry: null } },
              },
            ],
          });
        }
        return jsonResponse(200, { total: 2, page: 2, page_size: 100, items: [] });
      },
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    const resources = await source.listResources('mount');
    expect(resources).toEqual([
      {
        kind: 'mount',
        id: 3,
        name: '梦光符文牡鹿',
        targets: { spellId: 80000, itemId: 91000, npcId: 9140000 },
      },
      {
        kind: 'mount',
        id: 4,
        name: 'CoreHound2熔火恶犬',
        targets: { spellId: 80001, itemId: 91001, npcId: null },
      },
    ]);
    expect(calls[1]!.url).toBe('http://127.0.0.1:8000/api/resources/mount?page=1&page_size=100');
    expect(calls[1]!.authorization).toBe('Bearer tok-1');
  });

  it('当总数超过单页上限时应循环翻页', async () => {
    const pageItems = (start: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({
        id: start + i,
        name: `r${start + i}`,
        dbc: { spell: { id: null }, item: { id: null } },
        db: { item_template: null, creature_template: null },
      }));
    const { fetchFn, calls } = fakeFetch({
      '/api/auth/login': loginRoute,
      '/api/resources/mount': (url) => {
        const page = Number(url.searchParams.get('page'));
        if (page === 1) {
          return jsonResponse(200, { total: 101, items: pageItems(1, 100) });
        }
        return jsonResponse(200, { total: 101, items: pageItems(101, 1) });
      },
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    const resources = await source.listResources('mount');
    expect(resources).toHaveLength(101);
    expect(resources[100]?.id).toBe(101);
    expect(calls.filter((call) => call.url.includes('/api/resources/mount'))).toHaveLength(2);
  });

  it('当令牌被拒绝（401）时应重登一次并重试成功', async () => {
    let resourceCalls = 0;
    const { fetchFn, calls } = fakeFetch({
      '/api/auth/login': () => jsonResponse(200, { token: `tok-${calls.length}` }),
      '/api/resources/pet': () => {
        resourceCalls += 1;
        if (resourceCalls === 1) return new Response(null, { status: 401 });
        return jsonResponse(200, { total: 0, items: [] });
      },
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.listResources('pet')).resolves.toEqual([]);
    expect(calls.filter((call) => call.url.endsWith('/api/auth/login'))).toHaveLength(2);
  });

  it('当重登后仍 401 时应抛 UnauthorizedError', async () => {
    const { fetchFn } = fakeFetch({
      '/api/auth/login': loginRoute,
      '/api/resources/pet': () => new Response(null, { status: 401 }),
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.listResources('pet')).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('当响应结构不符时应抛错', async () => {
    const { fetchFn } = fakeFetch({
      '/api/auth/login': loginRoute,
      '/api/resources/mount': () => jsonResponse(200, { total: 1, items: [{ nope: true }] }),
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.listResources('mount')).rejects.toThrow();
  });
});

describe('createPreviewSource.listImages', () => {
  it('当资源有图片时应按源顺序返回相对路径与文件名', async () => {
    const { fetchFn, calls } = fakeFetch({
      '/api/auth/login': loginRoute,
      '/api/resources/mount/3/assets': () =>
        jsonResponse(200, {
          image_files: [
            { name: '冬脉符文牡鹿.png', relative_path: 'sources/mounts/foo/冬脉符文牡鹿.png' },
            { name: '动图.gif', relative_path: 'sources/mounts/foo/动图.gif' },
          ],
          m2_files: [],
        }),
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.listImages('mount', 3)).resolves.toEqual([
      { relativePath: 'sources/mounts/foo/冬脉符文牡鹿.png', name: '冬脉符文牡鹿.png' },
      { relativePath: 'sources/mounts/foo/动图.gif', name: '动图.gif' },
    ]);
    expect(calls[1]!.url).toBe('http://127.0.0.1:8000/api/resources/mount/3/assets');
  });
});

describe('createPreviewSource.fetchImage', () => {
  it('当图片存在时应返回字节并对每一段路径做 URL 编码', async () => {
    const path = 'sources/mounts/影叶 符文/冬脉.png';
    const { fetchFn, calls } = fakeFetch({
      '/api/auth/login': loginRoute,
      [`/api/preview/file/${path}`]: () => new Response(PNG, { status: 200 }),
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    const body = await source.fetchImage(path);
    expect(body).toEqual(PNG);
    const fileCall = calls.find((call) => call.url.includes('/api/preview/file/'))!;
    expect(fileCall.url).toBe(
      `http://127.0.0.1:8000/api/preview/file/sources/mounts/${encodeURIComponent('影叶 符文')}/${encodeURIComponent('冬脉.png')}`,
    );
  });

  it.each([404, 422])('当源端返回 HTTP %i 时应返回 missing 而不抛错', async (status) => {
    const { fetchFn } = fakeFetch({
      '/api/auth/login': loginRoute,
      '/api/preview/file/sources/npcs/x/a.png': () => new Response(null, { status }),
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.fetchImage('sources/npcs/x/a.png')).resolves.toBe('missing');
  });

  it('当令牌被拒绝（401）时应重登一次并重试', async () => {
    let fileCalls = 0;
    const { fetchFn } = fakeFetch({
      '/api/auth/login': loginRoute,
      '/api/preview/file/sources/npcs/x/a.png': () => {
        fileCalls += 1;
        return fileCalls === 1 ? new Response(null, { status: 401 }) : new Response(PNG);
      },
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.fetchImage('sources/npcs/x/a.png')).resolves.toEqual(PNG);
  });

  it('当重登后仍 401 时应抛 UnauthorizedError', async () => {
    const { fetchFn } = fakeFetch({
      '/api/auth/login': loginRoute,
      '/api/preview/file/sources/npcs/x/a.png': () => new Response(null, { status: 401 }),
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.fetchImage('sources/npcs/x/a.png')).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it('当源端返回 500 时应抛错', async () => {
    const { fetchFn } = fakeFetch({
      '/api/auth/login': loginRoute,
      '/api/preview/file/sources/npcs/x/a.png': () => new Response('boom', { status: 500 }),
    });
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.fetchImage('sources/npcs/x/a.png')).rejects.toThrow(/HTTP 500/);
  });

  it.each([
    ['以斜杠开头', '/etc/passwd'],
    ['含 .. 段', 'sources/../secret.png'],
    ['含反斜杠', 'sources\\a.png'],
    ['含控制字符', 'sources/a\nb.png'],
    ['空路径', ''],
    ['含空段', 'sources//a.png'],
  ])('当路径%s时应在发请求前抛错', async (_label, path) => {
    const { fetchFn, calls } = fakeFetch({});
    const source = createPreviewSource(optionsWith(fetchFn));

    await expect(source.fetchImage(path)).rejects.toThrow(/非法预览图路径/);
    expect(calls).toHaveLength(0);
  });
});

describe('previewFilePath', () => {
  it('当路径含中文与空格时应对每段编码并保留斜杠', () => {
    expect(previewFilePath('sources/npcs/兽人猪 NPC/a.png')).toBe(
      `/api/preview/file/sources/npcs/${encodeURIComponent('兽人猪 NPC')}/a.png`,
    );
  });

  it('当路径为正常三段时应通过校验', () => {
    expect(() => assertPreviewPath('sources/mounts/x/a.png')).not.toThrow();
  });
});
