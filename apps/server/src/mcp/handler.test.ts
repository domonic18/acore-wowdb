import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '../errors/app-error.js';

const VALID_TOKEN = `acwdb_mcp_${'A'.repeat(32)}`;
const FULL_TOKEN = `acwdb_mcp_${'B'.repeat(32)}`;
const RESTRICTED_TOKEN = `acwdb_mcp_${'C'.repeat(32)}`;

const readPublicContext = {
  tokenId: 1,
  tokenName: 'public-bot',
  scope: 'read_public' as const,
  allowedTools: null,
  qpsLimit: 10,
  dailyLimit: 100,
};

const readFullContext = {
  tokenId: 2,
  tokenName: 'ops-bot',
  scope: 'read_full' as const,
  allowedTools: null,
  qpsLimit: 10,
  dailyLimit: 100,
};

const restrictedContext = {
  tokenId: 3,
  tokenName: 'search-only',
  scope: 'read_public' as const,
  allowedTools: ['search_database' as const],
  qpsLimit: 10,
  dailyLimit: 100,
};

vi.mock('../db/kysely.js', () => ({
  getDb: () => {
    throw new Error('unit test 无数据库');
  },
  closeDb: async () => undefined,
}));

vi.mock('../db/redis.js', () => ({
  getReadyRedis: vi.fn().mockRejectedValue(new Error('redis down in unit test')),
  getRedis: vi.fn(),
  closeRedis: vi.fn(),
}));

vi.mock('../services/mcp-token.service.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    authenticateMcpToken: vi.fn(async (plaintext: string) => {
      if (plaintext === VALID_TOKEN) return readPublicContext;
      if (plaintext === FULL_TOKEN) return readFullContext;
      if (plaintext === RESTRICTED_TOKEN) return restrictedContext;
      return null;
    }),
  };
});

vi.mock('../services/mcp-quota.service.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    consumeTokenQuota: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock('../services/mcp-audit.service.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, writeMcpAudit: vi.fn().mockResolvedValue(undefined) };
});

vi.mock('../services/item.service.js', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, getItemDetail: vi.fn(), getSameModelItems: vi.fn().mockResolvedValue([]) };
});

const { createApp } = await import('../app.js');
const { authenticateMcpToken } = await import('../services/mcp-token.service.js');
const { consumeTokenQuota } = await import('../services/mcp-quota.service.js');
const { writeMcpAudit } = await import('../services/mcp-audit.service.js');
const itemService = await import('../services/item.service.js');

const app = createApp({ publicDir: null });

const DEFAULT_ACCEPT = 'application/json, text/event-stream';

interface CallOptions {
  readonly token?: string;
  readonly accept?: string | null;
}

function post(body: unknown, options: CallOptions = {}) {
  const req = request(app).post('/api/mcp').set('Content-Type', 'application/json');
  if (options.accept !== null) {
    req.set('Accept', options.accept ?? DEFAULT_ACCEPT);
  }
  if (options.token !== undefined) {
    req.set('Authorization', `Bearer ${options.token}`);
  }
  return req.send(JSON.stringify(body));
}

function initializeBody(id: number | string = 1) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'vitest', version: '1.0.0' },
    },
  };
}

function toolCall(name: string, args: Record<string, unknown>, id: number | string = 2) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(consumeTokenQuota).mockResolvedValue(undefined);
  vi.mocked(writeMcpAudit).mockResolvedValue(undefined);
  vi.mocked(authenticateMcpToken).mockImplementation(async (plaintext: string) => {
    if (plaintext === VALID_TOKEN) return readPublicContext;
    if (plaintext === FULL_TOKEN) return readFullContext;
    if (plaintext === RESTRICTED_TOKEN) return restrictedContext;
    return null;
  });
});

describe('POST /api/mcp 五重安全闸门与错误信封', () => {
  it('当请求方法为 GET 时应返回 405 METHOD_NOT_ALLOWED 且禁止缓存', async () => {
    const res = await request(app).get('/api/mcp');
    expect(res.status).toBe(405);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body).toMatchObject({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32005, message: '仅支持 POST 请求', data: { code: 'METHOD_NOT_ALLOWED' } },
    });
  });

  it.each(['put', 'delete'] as const)('当请求方法为 %s 时应返回 405', async (method) => {
    const res = await request(app)[method]('/api/mcp');
    expect(res.status).toBe(405);
    expect(res.body.error.data.code).toBe('METHOD_NOT_ALLOWED');
  });

  it('当 Content-Type 非 application/json 时应返回 400 BAD_REQUEST', async () => {
    const res = await request(app)
      .post('/api/mcp')
      .set('Content-Type', 'text/plain')
      .set('Accept', DEFAULT_ACCEPT)
      .send('{"jsonrpc":"2.0","id":1,"method":"initialize"}');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: -32600, data: { code: 'BAD_REQUEST' } });
  });

  it('当请求体不是合法 JSON 时应返回 400 INVALID_JSON 且 id 为 null', async () => {
    const res = await request(app)
      .post('/api/mcp')
      .set('Content-Type', 'application/json')
      .set('Accept', DEFAULT_ACCEPT)
      .send('{"jsonrpc":');
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, data: { code: 'INVALID_JSON' } },
    });
  });

  it('当请求体为空时应返回 400 INVALID_JSON', async () => {
    const res = await request(app)
      .post('/api/mcp')
      .set('Content-Type', 'application/json')
      .set('Accept', DEFAULT_ACCEPT)
      .send('');
    expect(res.status).toBe(400);
    expect(res.body.error.data.code).toBe('INVALID_JSON');
  });

  it('当请求体超过 64 KiB 时应返回 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await post({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      padding: 'x'.repeat(70 * 1024),
    });
    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32013, data: { code: 'PAYLOAD_TOO_LARGE' } },
    });
  });

  it('当请求体为 JSON 数组或缺少 method 时应返回 400 BAD_REQUEST', async () => {
    const arrayRes = await post([{ jsonrpc: '2.0', id: 1, method: 'initialize' }]);
    expect(arrayRes.status).toBe(400);
    expect(arrayRes.body.error.message).toContain('单个对象');

    const missingMethod = await post({ jsonrpc: '2.0', id: 5 });
    expect(missingMethod.status).toBe(400);
    expect(missingMethod.body).toMatchObject({
      id: 5,
      error: { code: -32600, data: { code: 'BAD_REQUEST' } },
    });
  });

  it('当缺少 Authorization 或令牌无效时应统一返回 401「令牌无效。」并回显 id', async () => {
    const noAuth = await post(initializeBody(11));
    expect(noAuth.status).toBe(401);
    expect(noAuth.body).toMatchObject({
      id: 11,
      error: { code: -32001, message: '令牌无效。', data: { code: 'UNAUTHORIZED' } },
    });

    const badAuth = await post(initializeBody('abc'), { token: 'acwdb_mcp_notvalid' });
    expect(badAuth.status).toBe(401);
    expect(badAuth.body.error.message).toBe('令牌无效。');
    expect(badAuth.body.id).toBe('abc');
  });

  it('当令牌合法且调用 initialize 时应返回 200 JSON 响应且不消耗配额', async () => {
    const res = await post(initializeBody(1), { token: VALID_TOKEN });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.body.jsonrpc).toBe('2.0');
    expect(res.body.id).toBe(1);
    expect(res.body.result.serverInfo).toMatchObject({ name: 'acore-wowdb' });
    expect(consumeTokenQuota).not.toHaveBeenCalled();
  });

  it('当 Authorization 的 Bearer scheme 为小写时应照常鉴权', async () => {
    const res = await request(app)
      .post('/api/mcp')
      .set('Content-Type', 'application/json')
      .set('Accept', DEFAULT_ACCEPT)
      .set('Authorization', `bearer ${VALID_TOKEN}`)
      .send(JSON.stringify(initializeBody(1)));
    expect(res.status).toBe(200);
    expect(res.body.result.serverInfo).toMatchObject({ name: 'acore-wowdb' });
  });

  it('当 read_public 令牌调用 tools/list 时应隐藏 read_full 工具', async () => {
    const res = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { token: VALID_TOKEN });
    expect(res.status).toBe(200);
    const names = (res.body.result.tools as { name: string }[]).map((tool) => tool.name);
    expect(names).toHaveLength(17);
    expect(names).not.toContain('get_sync_status');
  });

  it('当 read_full 令牌调用 tools/list 时应返回全部 18 个工具', async () => {
    const res = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { token: FULL_TOKEN });
    expect(res.status).toBe(200);
    expect(res.body.result.tools).toHaveLength(18);
  });

  it('当调用未知工具时应返回 403 FORBIDDEN', async () => {
    const res = await post(toolCall('drop_database', {}, 3), { token: VALID_TOKEN });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({
      id: 3,
      error: { code: -32003, data: { code: 'FORBIDDEN' } },
    });
    expect(consumeTokenQuota).not.toHaveBeenCalled();
  });

  it('当 read_public 令牌调用 read_full 工具时应返回 403', async () => {
    const res = await post(toolCall('get_sync_status', {}), { token: VALID_TOKEN });
    expect(res.status).toBe(403);
    expect(res.body.error.data.code).toBe('FORBIDDEN');
  });

  it('当令牌 allowedTools 不含目标工具时应返回 403', async () => {
    const restrictedFetch = await post(toolCall('get_item', { id: 1 }), {
      token: RESTRICTED_TOKEN,
    });
    expect(restrictedFetch.status).toBe(403);
    expect(restrictedFetch.body.error.data.code).toBe('FORBIDDEN');
  });

  it('当 read_public 令牌传 includeHidden=true 时应返回 403', async () => {
    const res = await post(toolCall('search_database', { q: '影之哀伤', includeHidden: true }), {
      token: VALID_TOKEN,
    });
    expect(res.status).toBe(403);
    expect(res.body.error.data.code).toBe('FORBIDDEN');
    expect(consumeTokenQuota).not.toHaveBeenCalled();
  });

  it('当工具参数不合法时应返回 400 INVALID_PARAMS 并附字段级 issues', async () => {
    const res = await post(toolCall('get_item', {}), { token: VALID_TOKEN });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      id: 2,
      error: { code: -32602, data: { code: 'INVALID_PARAMS' } },
    });
    expect(res.body.error.data.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: 'id' })]),
    );
    expect(consumeTokenQuota).not.toHaveBeenCalled();
  });

  it('当 require-one-of 约束不满足时应返回 400 INVALID_PARAMS', async () => {
    const res = await post(toolCall('get_mount', {}), { token: VALID_TOKEN });
    expect(res.status).toBe(400);
    expect(res.body.error.data.code).toBe('INVALID_PARAMS');
    expect(consumeTokenQuota).not.toHaveBeenCalled();
  });

  it('当令牌配额超限时应返回 429 并附 Retry-After 与 retryAfterSec', async () => {
    vi.mocked(consumeTokenQuota).mockRejectedValueOnce(
      AppError.rateLimited('令牌日配额已耗尽', 42),
    );
    const res = await post(toolCall('get_item', { id: 1 }), { token: VALID_TOKEN });
    expect(res.status).toBe(429);
    expect(res.headers['retry-after']).toBe('42');
    expect(res.body).toMatchObject({
      error: { code: -32029, data: { code: 'RATE_LIMITED', retryAfterSec: 42 } },
    });
  });

  it('当 Redis 配额服务不可用时应返回 503 RATE_LIMIT_UNAVAILABLE', async () => {
    vi.mocked(consumeTokenQuota).mockRejectedValueOnce(AppError.rateLimitUnavailable());
    const res = await post(toolCall('get_item', { id: 1 }), { token: VALID_TOKEN });
    expect(res.status).toBe(503);
    expect(res.body.error.data.code).toBe('RATE_LIMIT_UNAVAILABLE');
  });

  it('当工具业务未命中时应返回 isError 结果并按失败写入审计', async () => {
    vi.mocked(itemService.getItemDetail).mockRejectedValueOnce(
      AppError.notFound('物品 999999 不存在'),
    );
    const res = await post(toolCall('get_item', { id: 999999, include: ['sameModel'] }), {
      token: VALID_TOKEN,
    });
    expect(res.status).toBe(200);
    expect(res.body.result).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: 'NOT_FOUND: 物品 999999 不存在' }],
    });
    expect(writeMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tokenId: 1,
        toolName: 'get_item',
        isOk: false,
        errorCode: 'NOT_FOUND',
        resultCount: null,
      }),
    );
  });

  it('当工具执行成功时应返回 JSON 文本结果并按成功写入审计', async () => {
    vi.mocked(itemService.getItemDetail).mockResolvedValueOnce({
      id: 49623,
      nameZh: '影之哀伤',
      nameEn: 'Shadowmourne',
      descriptionZh: null,
      icon: 'inv_axe_113',
      displayId: 65153,
      quality: 5,
      itemClass: 2,
      itemSubclass: 1,
      inventoryType: 17,
      itemLevel: 284,
      requiredLevel: 80,
      bonding: 1,
      allowableClassMask: 35,
      allowableRaceMask: 0xffffffff,
      itemSetId: null,
      sourceMask: 0,
      armor: 0,
      dps: 344.05,
      delay: 3700,
      stats: {
        str: 223,
        agi: 0,
        sta: 198,
        int: 0,
        spi: 0,
        sp: 0,
        ap: 0,
        crit: 114,
        haste: 0,
        hit: 0,
        arp: 114,
        resil: 0,
      },
      cuFlags: 0,
      detail: {},
      model: null,
      previews: [],
    } as unknown as Awaited<ReturnType<typeof itemService.getItemDetail>>);
    vi.mocked(itemService.getSameModelItems).mockResolvedValueOnce([]);

    const res = await post(toolCall('get_item', { id: 49623, include: ['sameModel'] }), {
      token: VALID_TOKEN,
    });
    expect(res.status).toBe(200);
    expect(res.body.result.isError).toBeUndefined();
    const text = res.body.result.content[0].text as string;
    const payload = JSON.parse(text) as { item: { id: number }; url: string };
    expect(payload.item.id).toBe(49623);
    expect(payload.url).toContain('/item/49623');
    expect(writeMcpAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        tokenId: 1,
        toolName: 'get_item',
        isOk: true,
        errorCode: null,
        resultCount: 1,
      }),
    );
  });
});
