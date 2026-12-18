import { CU_FLAGS } from '@acore-wowdb/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { runMcpTokenCli } from '../src/cli/mcp-token.js';
import { env, pgConn } from '../src/config/env.js';
import { closeDb, getDb } from '../src/db/kysely.js';
import { closeRedis, getRedis } from '../src/db/redis.js';
import { resetCacheVersionForTest } from '../src/services/cache.service.js';
import { cleanupExpiredAudit } from '../src/services/mcp-audit.service.js';
import {
  createMcpToken,
  revokeMcpToken,
  rotateMcpToken,
  type IssuedMcpToken,
} from '../src/services/mcp-token.service.js';

const ACCEPT = 'application/json, text/event-stream';
const app = createApp({ publicDir: null });

async function clearTestRedisKeys(): Promise<void> {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  const keys = await redis.keys(`${env.REDIS_KEY_PREFIX}*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}

function mcPost(body: unknown, token?: string) {
  const req = request(app)
    .post('/api/mcp')
    .set('Content-Type', 'application/json')
    .set('Accept', ACCEPT);
  if (token !== undefined) {
    req.set('Authorization', `Bearer ${token}`);
  }
  return req.send(JSON.stringify(body));
}

function toolCall(name: string, args: Record<string, unknown>, id: number | string = 2) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args },
  };
}

function initializeBody(id: number | string = 1) {
  return {
    jsonrpc: '2.0',
    id,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'vitest-integration', version: '1.0.0' },
    },
  };
}

describe('MCP /api/mcp 真实库与 Redis 集成测试', () => {
  let publicToken: IssuedMcpToken;
  let fullToken: IssuedMcpToken;
  let limitedToken: IssuedMcpToken;
  let revokedToken: IssuedMcpToken;
  let expiredToken: IssuedMcpToken;
  let rotatedToken: IssuedMcpToken;
  let rotatedOldPlaintext: string;

  beforeAll(async () => {
    if (!pgConn.database.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_PG_URL 指向 ${pgConn.database}`,
      );
    }

    resetCacheVersionForTest();
    await clearTestRedisKeys();

    const redis = getRedis();
    await redis.set(`${env.REDIS_KEY_PREFIX}version`, 'test-v1');

    const db = getDb();
    await db.deleteFrom('wowdb_sys_mcp_audit').execute();
    await db.deleteFrom('wowdb_sys_mcp_tokens').execute();
    await db.deleteFrom('wowdb_item_sources').execute();
    await db.deleteFrom('wowdb_search_index').execute();
    await db.deleteFrom('wowdb_items').execute();
    await db.deleteFrom('wowdb_mounts').execute();

    await db
      .insertInto('wowdb_items')
      .values({
        id: 49623,
        name_zh: '影之哀伤',
        name_en: 'Shadowmourne',
        description_zh: '霜之哀伤的镜像',
        description_en: null,
        icon: 'inv_axe_113',
        display_id: 65153,
        quality: 5,
        item_class: 2,
        item_subclass: 1,
        inventory_type: 17,
        item_level: 284,
        required_level: 80,
        bonding: 1,
        allowable_class_mask: 35,
        allowable_race_mask: 0xffffffff,
        item_set_id: null,
        source_mask: 0,
        armor: 0,
        dps: 344.05,
        delay: 3700,
        stat_str: 223,
        stat_agi: 0,
        stat_sta: 198,
        stat_int: 0,
        stat_spi: 0,
        stat_sp: 0,
        stat_ap: 0,
        stat_crit: 114,
        stat_haste: 0,
        stat_hit: 0,
        stat_arp: 114,
        stat_resil: 0,
        cu_flags: CU_FLAGS.UNAVAILABLE,
        detail_json: JSON.stringify({
          sellPrice: 504762,
          maxCount: 1,
          maxDurability: 145,
        }),
      })
      .execute();

    // 坐骑列表只 join 物品 / 生物取名称，缰绳与模型都缺失的坐骑也应列出并可直达详情页
    await db
      .insertInto('wowdb_mounts')
      .values({
        spell_id: 458,
        item_id: null,
        creature_id: null,
        name_zh: '棕色马',
        name_en: 'Brown Horse',
        icon: 'ability_mount_ridinghorse',
        mount_type: 'ground',
        source_mask: 0,
        speed_ground: 60,
        speed_flying: 0,
        cu_flags: 0,
        detail_json: JSON.stringify({}),
      })
      .execute();

    publicToken = await createMcpToken({
      name: 'it-public',
      scope: 'read_public',
      allowedTools: null,
      qpsLimit: 10,
      dailyLimit: 1000,
      expiresAt: null,
    });
    fullToken = await createMcpToken({
      name: 'it-full',
      scope: 'read_full',
      allowedTools: null,
      qpsLimit: 10,
      dailyLimit: 1000,
      expiresAt: null,
    });
    limitedToken = await createMcpToken({
      name: 'it-limited',
      scope: 'read_public',
      allowedTools: ['get_item'],
      qpsLimit: 10,
      dailyLimit: 2,
      expiresAt: null,
    });
    const toRevoke = await createMcpToken({
      name: 'it-revoked',
      scope: 'read_public',
      allowedTools: null,
      qpsLimit: 10,
      dailyLimit: 1000,
      expiresAt: null,
    });
    revokedToken = {
      token: (await revokeMcpToken(toRevoke.token.id)) ?? toRevoke.token,
      plaintext: toRevoke.plaintext,
    };
    expiredToken = await createMcpToken({
      name: 'it-expired',
      scope: 'read_public',
      allowedTools: null,
      qpsLimit: 10,
      dailyLimit: 1000,
      expiresAt: new Date(Date.now() - 60_000),
    });
    const beforeRotate = await createMcpToken({
      name: 'it-rotate',
      scope: 'read_public',
      allowedTools: null,
      qpsLimit: 10,
      dailyLimit: 1000,
      expiresAt: null,
    });
    const afterRotate = await rotateMcpToken(beforeRotate.token.id);
    if (!afterRotate) throw new Error('轮换令牌失败');
    rotatedToken = afterRotate;
    rotatedOldPlaintext = beforeRotate.plaintext;
  });

  afterAll(async () => {
    await getDb().deleteFrom('wowdb_sys_mcp_audit').execute();
    await getDb().deleteFrom('wowdb_sys_mcp_tokens').execute();
    await closeDb();
    await closeRedis();
  });

  it('当初始化握手时应返回无状态 JSON 响应且不暴露会话头', async () => {
    const res = await mcPost(initializeBody(1), publicToken.plaintext);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.headers['mcp-session-id']).toBeUndefined();
    expect(res.body.result.serverInfo).toMatchObject({ name: 'acore-wowdb' });
  });

  it('当不同作用域令牌调用 tools/list 时应按作用域隐藏 read_full 工具', async () => {
    const publicRes = await mcPost(
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
      publicToken.plaintext,
    );
    const publicNames = (publicRes.body.result.tools as { name: string }[]).map((t) => t.name);
    expect(publicNames).toHaveLength(17);
    expect(publicNames).not.toContain('get_sync_status');

    const fullRes = await mcPost(
      { jsonrpc: '2.0', id: 3, method: 'tools/list' },
      fullToken.plaintext,
    );
    expect(fullRes.body.result.tools).toHaveLength(18);
  });

  it('当调用 get_item 命中时应返回结果并写入成功审计行', async () => {
    const res = await mcPost(
      toolCall('get_item', { id: 49623, include: ['sameModel'] }, 10),
      publicToken.plaintext,
    );
    expect(res.status).toBe(200);
    expect(res.body.result.isError).toBeUndefined();
    const payload = JSON.parse(res.body.result.content[0].text as string) as {
      item: { id: number; nameZh: string };
      url: string;
      sameModel: unknown[];
    };
    expect(payload.item).toMatchObject({ id: 49623, nameZh: '影之哀伤' });
    expect(payload.url).toContain('/item/49623');
    expect(payload.sameModel).toEqual([]);

    const auditRow = await getDb()
      .selectFrom('wowdb_sys_mcp_audit')
      .selectAll()
      .where('token_id', '=', publicToken.token.id)
      .where('tool_name', '=', 'get_item')
      .orderBy('id', 'desc')
      .executeTakeFirstOrThrow();
    expect(auditRow.is_ok).toBe(true);
    expect(auditRow.error_code).toBeNull();
    expect(auditRow.result_count).toBe(1);
    expect(auditRow.args_summary).toContain('49623');
  });

  it('当调用 list_mounts 命中时应把坐骑详情 URL 指向法术页而不是不存在的 /mount 路由', async () => {
    const res = await mcPost(toolCall('list_mounts', { q: '棕色马' }), publicToken.plaintext);
    expect(res.status).toBe(200);
    expect(res.body.result.isError).toBeUndefined();
    const payload = JSON.parse(res.body.result.content[0].text as string) as {
      items: { spellId: number; url: string }[];
    };
    expect(payload.items).toHaveLength(1);
    expect(payload.items[0]).toMatchObject({
      spellId: 458,
      url: expect.stringMatching(/\/spell\/458$/),
    });
  });

  it('当调用 get_item 业务未命中时应返回 isError 结果并写入失败审计行', async () => {
    const res = await mcPost(
      toolCall('get_item', { id: 999999, include: ['sameModel'] }, 11),
      publicToken.plaintext,
    );
    expect(res.status).toBe(200);
    expect(res.body.result).toMatchObject({
      isError: true,
      content: [{ type: 'text', text: 'NOT_FOUND: 物品 999999 不存在' }],
    });

    const auditRow = await getDb()
      .selectFrom('wowdb_sys_mcp_audit')
      .selectAll()
      .where('token_id', '=', publicToken.token.id)
      .where('tool_name', '=', 'get_item')
      .where('is_ok', '=', false)
      .orderBy('id', 'desc')
      .executeTakeFirstOrThrow();
    expect(auditRow.error_code).toBe('NOT_FOUND');
  });

  it('当受 allowedTools 限制的令牌调用未授权工具时应返回 403', async () => {
    const res = await mcPost(toolCall('list_items', { q: '影' }, 12), limitedToken.plaintext);
    expect(res.status).toBe(403);
    expect(res.body.error.data.code).toBe('FORBIDDEN');
  });

  it('当令牌日配额耗尽时应返回 429 并附 retryAfterSec 与 Retry-After', async () => {
    const first = await mcPost(
      toolCall('get_item', { id: 49623, include: ['sameModel'] }, 20),
      limitedToken.plaintext,
    );
    expect(first.status).toBe(200);

    const second = await mcPost(
      toolCall('get_item', { id: 49623, include: ['sameModel'] }, 21),
      limitedToken.plaintext,
    );
    expect(second.status).toBe(200);

    const third = await mcPost(
      toolCall('get_item', { id: 49623, include: ['sameModel'] }, 22),
      limitedToken.plaintext,
    );
    expect(third.status).toBe(429);
    expect(third.headers['retry-after']).toBeDefined();
    expect(third.body.error.data).toMatchObject({ code: 'RATE_LIMITED' });
    expect(Number(third.body.error.data.retryAfterSec)).toBeGreaterThan(0);
  });

  it('当令牌已吊销或已过期时应统一返回 401「令牌无效。」', async () => {
    const revokedRes = await mcPost(initializeBody(30), revokedToken.plaintext);
    expect(revokedRes.status).toBe(401);
    expect(revokedRes.body.error).toMatchObject({ message: '令牌无效。' });

    const expiredRes = await mcPost(initializeBody(31), expiredToken.plaintext);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error).toMatchObject({ message: '令牌无效。' });
  });

  it('当令牌轮换后旧明文应失效而新明文可用', async () => {
    const oldRes = await mcPost(initializeBody(40), rotatedOldPlaintext);
    expect(oldRes.status).toBe(401);

    const newRes = await mcPost(initializeBody(41), rotatedToken.plaintext);
    expect(newRes.status).toBe(200);
  });

  it('当 read_public 令牌调用 read_full 工具或传 includeHidden 时应返回 403', async () => {
    const scopeRes = await mcPost(toolCall('get_sync_status', {}, 50), publicToken.plaintext);
    expect(scopeRes.status).toBe(403);
    expect(scopeRes.body.error.data.code).toBe('FORBIDDEN');

    const hiddenRes = await mcPost(
      toolCall('search_database', { q: '影之哀伤', includeHidden: true }, 51),
      publicToken.plaintext,
    );
    expect(hiddenRes.status).toBe(403);
    expect(hiddenRes.body.error.data.code).toBe('FORBIDDEN');

    const fullRes = await mcPost(
      toolCall('search_database', { q: '影之哀伤', includeHidden: true }, 52),
      fullToken.plaintext,
    );
    expect(fullRes.status).toBe(200);
  });

  it('当令牌 CLI 读取列表与统计时应反映真实数据', async () => {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const io = {
      stdout: (text: string) => stdout.push(text),
      stderr: (text: string) => stderr.push(text),
    };
    const listCode = await runMcpTokenCli(['list', '--json'], io);
    expect(listCode).toBe(0);
    const tokens = JSON.parse(stdout.join('')) as { id: number; name: string; createdAt: string }[];
    const listed = tokens.find((token) => token.id === publicToken.token.id);
    expect(listed).toBeDefined();
    // created_at 必须写 UTC，避免数据库会话时区不是 UTC 时偏移（CURRENT_TIMESTAMP 默认值会跟随会话时区）
    expect(Math.abs(new Date(listed?.createdAt ?? '').getTime() - Date.now())).toBeLessThan(60_000);
    expect(stderr.join('')).toBe('');

    stdout.length = 0;
    const statsCode = await runMcpTokenCli(
      ['stats', '--days', '7', '--token-id', String(publicToken.token.id), '--json'],
      io,
    );
    expect(statsCode).toBe(0);
    const stats = JSON.parse(stdout.join('')) as {
      tokens: { tokenId: number; totalCalls: number; lastCalledAt: string | null }[];
      tools: { toolName: string; totalCalls: number }[];
    };
    expect(stats.tokens[0]?.totalCalls).toBeGreaterThanOrEqual(2);
    expect(
      Math.abs(new Date(stats.tokens[0]?.lastCalledAt ?? '').getTime() - Date.now()),
    ).toBeLessThan(60_000);
    expect(stats.tools.some((tool) => tool.toolName === 'get_item')).toBe(true);
  });

  it('当清理过期审计时应只删除早于留存期的行', async () => {
    const oldDate = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
    await getDb()
      .insertInto('wowdb_sys_mcp_audit')
      .values({
        token_id: publicToken.token.id,
        token_name: 'it-public',
        tool_name: 'legacy_tool',
        args_summary: '{}',
        is_ok: true,
        error_code: null,
        result_count: 1,
        duration_ms: 1,
        client_ip: '127.0.0.1',
        created_at: oldDate,
      })
      .execute();

    const deleted = await cleanupExpiredAudit(90);
    expect(deleted).toBeGreaterThanOrEqual(1);

    const remaining = await getDb()
      .selectFrom('wowdb_sys_mcp_audit')
      .select('id')
      .where('tool_name', '=', 'legacy_tool')
      .execute();
    expect(remaining).toHaveLength(0);
  });
});
