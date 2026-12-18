import { describe, expect, it } from 'vitest';

import {
  createAcoreResClient,
  UnauthorizedError,
  type AcoreResClientOptions,
  type FetchFn,
} from './acore-res-client.js';

const BASE_URL = 'http://127.0.0.1:8000/';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function optionsWith(fetchFn: FetchFn, overrides: Partial<AcoreResClientOptions> = {}) {
  return {
    baseUrl: BASE_URL,
    username: 'wowdb-sync',
    password: 'secret-pw',
    fetchFn,
    ...overrides,
  };
}

describe('createAcoreResClient.login', () => {
  it('当并发多次登录时应共享同一个登录请求', async () => {
    let loginCalls = 0;
    const fetchFn: FetchFn = async () => {
      loginCalls += 1;
      return jsonResponse(200, { token: 'tok-1' });
    };
    const client = createAcoreResClient(optionsWith(fetchFn));

    const tokens = await Promise.all([client.login(), client.login(), client.login()]);
    expect(tokens).toEqual(['tok-1', 'tok-1', 'tok-1']);
    expect(loginCalls).toBe(1);
  });

  it('当已有令牌且未传 force 时 login 应复用令牌而不发请求', async () => {
    let loginCalls = 0;
    const fetchFn: FetchFn = async () => {
      loginCalls += 1;
      return jsonResponse(200, { token: `tok-${loginCalls}` });
    };
    const client = createAcoreResClient(optionsWith(fetchFn));

    await expect(client.login()).resolves.toBe('tok-1');
    await expect(client.login()).resolves.toBe('tok-1');
    expect(loginCalls).toBe(1);
  });

  it('当传入 force 时应丢弃旧令牌并重新登录', async () => {
    let loginCalls = 0;
    const fetchFn: FetchFn = async () => {
      loginCalls += 1;
      return jsonResponse(200, { token: `tok-${loginCalls}` });
    };
    const client = createAcoreResClient(optionsWith(fetchFn));

    await expect(client.login()).resolves.toBe('tok-1');
    await expect(client.login(true)).resolves.toBe('tok-2');
    expect(loginCalls).toBe(2);
  });
});

describe('createAcoreResClient.authedGet', () => {
  it('当尚无令牌时应先登录再携带新令牌请求', async () => {
    const seen: string[] = [];
    const fetchFn: FetchFn = async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === '/api/auth/login') return jsonResponse(200, { token: 'tok-1' });
      seen.push(new Headers(init?.headers).get('authorization') ?? '');
      return jsonResponse(200, { ok: true });
    };
    const client = createAcoreResClient(optionsWith(fetchFn));

    await expect(
      client.authedGetOk('/api/resources/mount', 'GET /api/resources/mount'),
    ).resolves.toMatchObject({ ok: true });
    expect(seen).toEqual(['Bearer tok-1']);
  });

  it('当请求 401 时应重登一次并重试一次', async () => {
    let resourceCalls = 0;
    let loginCalls = 0;
    const fetchFn: FetchFn = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === '/api/auth/login') {
        loginCalls += 1;
        return jsonResponse(200, { token: `tok-${loginCalls}` });
      }
      resourceCalls += 1;
      return resourceCalls === 1 ? new Response(null, { status: 401 }) : jsonResponse(200, {});
    };
    const client = createAcoreResClient(optionsWith(fetchFn));
    await client.login();

    const res = await client.authedGet('/api/resources/mount');
    expect(res.status).toBe(200);
    expect(loginCalls).toBe(2);
  });

  it('当重登后仍 401 时 authedGetOk 应抛 UnauthorizedError', async () => {
    const fetchFn: FetchFn = async (input) => {
      const url = new URL(String(input));
      if (url.pathname === '/api/auth/login') return jsonResponse(200, { token: 'tok-1' });
      return new Response(null, { status: 401 });
    };
    const client = createAcoreResClient(optionsWith(fetchFn));

    await expect(
      client.authedGetOk('/api/resources/pet', 'GET /api/resources/pet'),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('当非 401 非 2xx 时 ensureOk 应抛携带标签与状态码的普通错误', () => {
    const client = createAcoreResClient(optionsWith(async () => new Response()));
    expect(() => client.ensureOk(new Response('x', { status: 503 }), 'GET /x')).toThrow(
      'GET /x → HTTP 503',
    );
  });
});
