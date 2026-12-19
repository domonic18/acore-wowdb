import { describe, expect, it } from 'vitest';

import { UnauthorizedError, type FetchFn } from './acore-res-client.js';
import { assertIconName, createIconSource, type IconSourceOptions } from './icon-source.js';

const BASE_URL = 'http://127.0.0.1:8000/';
const WEBP = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x01, 0x02, 0x03]);

interface RecordedCall {
  readonly url: string;
  readonly method: string;
  readonly authorization: string | null;
  readonly body: string;
  readonly signal: AbortSignal | null | undefined;
}

/** 按路径分发的假 fetch：记录每次调用，按 routes 返回；未登记的路径 500 */
function fakeFetch(routes: Record<string, () => Response>): {
  fetchFn: FetchFn;
  calls: RecordedCall[];
} {
  const calls: RecordedCall[] = [];
  const fetchFn: FetchFn = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push({
      url: url.toString(),
      method: init?.method ?? 'GET',
      authorization: new Headers(init?.headers).get('authorization'),
      body: init?.body === undefined ? '' : String(init.body),
      signal: init?.signal,
    });
    const route = routes[decodeURIComponent(url.pathname)];
    if (!route) return new Response('unexpected ' + url.pathname, { status: 500 });
    return route();
  };
  return { fetchFn, calls };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function optionsWith(
  fetchFn: FetchFn,
  overrides: Partial<IconSourceOptions> = {},
): IconSourceOptions {
  return {
    baseUrl: BASE_URL,
    username: 'wowdb-sync',
    password: 'secret-pw',
    fetchFn,
    ...overrides,
  };
}

describe('createIconSource.login', () => {
  it('当账号密码正确时应返回令牌并在请求体里携带凭据', async () => {
    const { fetchFn, calls } = fakeFetch({
      '/api/auth/login': () =>
        jsonResponse(200, { token: 'tok-1', username: 'wowdb-sync', role: 'viewer' }),
    });
    const source = createIconSource(optionsWith(fetchFn));

    await expect(source.login()).resolves.toBe('tok-1');
    expect(calls).toHaveLength(1);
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
      const source = createIconSource(optionsWith(fetchFn));

      await expect(source.login()).rejects.toThrow(new RegExp(`HTTP ${status}`));
      await expect(source.login()).rejects.not.toBeInstanceOf(UnauthorizedError);
    },
  );

  it('当响应缺少 token 时应抛错', async () => {
    const { fetchFn } = fakeFetch({
      '/api/auth/login': () => jsonResponse(200, { username: 'x' }),
    });
    await expect(createIconSource(optionsWith(fetchFn)).login()).rejects.toThrow();
  });
});

describe('createIconSource.listIcons', () => {
  it('当已登录时应携带 Bearer 令牌返回清单', async () => {
    const { fetchFn, calls } = fakeFetch({
      '/api/auth/login': () => jsonResponse(200, { token: 'tok-2' }),
      '/api/preview/icons': () => jsonResponse(200, ['inv_sword_04', 'spell_fire_flamebolt']),
    });
    const source = createIconSource(optionsWith(fetchFn));
    await source.login();

    await expect(source.listIcons()).resolves.toEqual(['inv_sword_04', 'spell_fire_flamebolt']);
    expect(calls[1]).toMatchObject({
      url: 'http://127.0.0.1:8000/api/preview/icons',
      authorization: 'Bearer tok-2',
    });
  });

  it('当令牌被拒绝（401）时应抛 UnauthorizedError', async () => {
    const { fetchFn } = fakeFetch({
      '/api/preview/icons': () => new Response(null, { status: 401 }),
    });
    await expect(createIconSource(optionsWith(fetchFn)).listIcons()).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it.each([
    ['对象而非数组', { icons: [] }],
    ['元素含数字', ['a', 1]],
  ])('当清单为%s时应抛错', async (_label, body) => {
    const { fetchFn } = fakeFetch({ '/api/preview/icons': () => jsonResponse(200, body) });
    await expect(createIconSource(optionsWith(fetchFn)).listIcons()).rejects.toThrow();
  });
});

describe('createIconSource.fetchIcon', () => {
  it('当图标存在时应返回字节并对图标名做 URL 编码', async () => {
    const { fetchFn, calls } = fakeFetch({
      '/api/preview/icon/achievement_boss_archimonde ': () =>
        new Response(WEBP, { status: 200, headers: { 'content-type': 'image/webp' } }),
    });
    const source = createIconSource(optionsWith(fetchFn));

    const body = await source.fetchIcon('achievement_boss_archimonde ');
    expect(Buffer.isBuffer(body)).toBe(true);
    expect(body).toEqual(WEBP);
    expect(calls[0]!.url).toBe(
      'http://127.0.0.1:8000/api/preview/icon/achievement_boss_archimonde%20',
    );
  });

  it.each([404, 422])('当源端返回 HTTP %i 时应返回 missing 而不抛错', async (status) => {
    const { fetchFn } = fakeFetch({
      '/api/preview/icon/inv_missing': () => new Response(null, { status }),
    });
    await expect(createIconSource(optionsWith(fetchFn)).fetchIcon('inv_missing')).resolves.toBe(
      'missing',
    );
  });

  it('当令牌被拒绝（401）时应抛 UnauthorizedError', async () => {
    const { fetchFn } = fakeFetch({
      '/api/preview/icon/inv_sword_04': () => new Response(null, { status: 401 }),
    });
    await expect(
      createIconSource(optionsWith(fetchFn)).fetchIcon('inv_sword_04'),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it.each([500, 503])('当源端返回 HTTP %i 时应抛错', async (status) => {
    const { fetchFn } = fakeFetch({
      '/api/preview/icon/inv_sword_04': () => new Response('boom', { status }),
    });
    await expect(createIconSource(optionsWith(fetchFn)).fetchIcon('inv_sword_04')).rejects.toThrow(
      new RegExp(`HTTP ${status}`),
    );
  });

  it.each([
    ['含斜杠', '../etc/passwd'],
    ['含反斜杠', 'a\\b'],
    ['含控制字符', 'a\nb'],
    ['为空', ''],
    ['超过 255 字符', 'a'.repeat(256)],
  ])('当图标名%s时应在发请求前抛错', async (_label, name) => {
    const { fetchFn, calls } = fakeFetch({});
    await expect(createIconSource(optionsWith(fetchFn)).fetchIcon(name)).rejects.toThrow(
      /非法图标名/,
    );
    expect(calls).toHaveLength(0);
  });

  it('当请求超时时应随 AbortSignal 拒绝', async () => {
    const hanging: FetchFn = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    await expect(
      createIconSource(optionsWith(hanging, { timeoutMs: 10 })).fetchIcon('inv_sword_04'),
    ).rejects.toThrow();
  });
});

describe('assertIconName', () => {
  it.each([
    'inv_sword_04',
    "achievement_boss_kael'thasssunstrider_01",
    'ability_druid_mangle.tga',
    'a b&c-d]',
  ])('当图标名为源目录里真实存在的 %j 时应放行', (name) => {
    expect(() => assertIconName(name)).not.toThrow();
  });
});
