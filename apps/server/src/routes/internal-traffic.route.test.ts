import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../config/env.js';
import { createApp } from '../app.js';
import * as systemConfigRepo from '../repositories/system-config.repo.js';
import { resetSystemConfigCache } from '../services/system-config.service.js';

vi.mock('../db/kysely.js', () => ({
  getDb: () => {
    throw new Error('unit test 无数据库');
  },
  closeDb: async () => undefined,
}));

// 默认模拟「读库成功但无配置行」（有效值全部来自环境变量回落），降级场景由个别用例改为 reject
vi.mock('../repositories/system-config.repo.js', () => ({
  listSystemConfigRows: vi.fn(),
  upsertSystemConfigRow: vi.fn(),
  deleteSystemConfigRow: vi.fn(),
}));

const redisState = {
  hashes: new Map<string, Map<string, number>>(),
  hll: new Map<string, Set<string>>(),
};

vi.mock('../db/redis.js', () => ({
  getReadyRedis: async () => ({
    pipeline: () => {
      const commands: Array<[string, unknown[]]> = [];
      const chain = {
        hgetall(...args: unknown[]) {
          commands.push(['hgetall', args]);
          return chain;
        },
        pfcount(...args: unknown[]) {
          commands.push(['pfcount', args]);
          return chain;
        },
        get(...args: unknown[]) {
          commands.push(['get', args]);
          return chain;
        },
        exec: async () =>
          commands.map(([command, args]) => {
            const key = String(args[0]);
            if (command === 'hgetall') {
              const hash = redisState.hashes.get(key);
              return [null, hash ? Object.fromEntries(hash) : {}];
            }
            if (command === 'get') {
              return [null, null];
            }
            return [null, redisState.hll.get(key)?.size ?? 0];
          }),
      };
      return chain;
    },
  }),
  closeRedis: async () => undefined,
}));

const AUTH = { Authorization: 'Bearer test-traffic-token' };
const RANGE = { from: '2026-12-17T02:00:00Z', to: '2026-12-18T02:00:00Z' };
const mockedListConfigRows = vi.mocked(systemConfigRepo.listSystemConfigRows);

beforeEach(() => {
  mockedListConfigRows.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  env.TRAFFIC_EXPORT_TOKEN = 'test-traffic-token';
  resetSystemConfigCache();
  redisState.hashes.clear();
  redisState.hll.clear();
});

describe('GET /api/internal/traffic', () => {
  it('当令牌正确时应返回契约 v1 载荷且禁止缓存', async () => {
    redisState.hashes.set(
      `${env.REDIS_KEY_PREFIX}traffic:h:2026121801`,
      new Map([['page|item|2|0', 7]]),
    );
    redisState.hll.set(`${env.REDIS_KEY_PREFIX}traffic:uv:2026-12-18:page:0`, new Set(['a', 'b']));

    const response = await request(createApp({ publicDir: null }))
      .get('/api/internal/traffic')
      .query(RANGE)
      .set(AUTH);

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toMatchObject({
      version: 1,
      service: 'acore-wowdb',
      range: { from: '2026-12-17T02:00:00.000Z', to: '2026-12-18T02:00:00.000Z' },
      hours: [
        {
          hour: '2026-12-18T01:00:00.000Z',
          partial: false,
          rows: [{ kind: 'page', route: 'item', status: 2, bot: false, pv: 7 }],
        },
      ],
      days: [{ day: '2026-12-18', kind: 'page', route: '*', bot: false, uv: 2 }],
    });
  });

  it('当缺少令牌或令牌错误时应返回 401', async () => {
    const app = createApp({ publicDir: null });
    const missing = await request(app).get('/api/internal/traffic');
    const wrong = await request(app)
      .get('/api/internal/traffic')
      .set('Authorization', 'Bearer nope');

    expect(missing.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(wrong.headers['cache-control']).toBe('no-store');
    expect(wrong.body).toEqual({ error: { code: 'UNAUTHORIZED', message: '令牌无效' } });
  });

  it('当服务端未配置令牌时应与不存在路径同为 404', async () => {
    env.TRAFFIC_EXPORT_TOKEN = '';
    resetSystemConfigCache();
    const app = createApp({ publicDir: null });
    const response = await request(app).get('/api/internal/traffic').set(AUTH);
    const unknown = await request(app).get('/api/internal/nothing');

    expect(response.status).toBe(404);
    expect(response.body).toEqual(unknown.body);
    expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: '资源不存在' } });
  });

  it('当冷实例读库失败且环境变量无令牌时应返回 503 而非冒充「功能关闭」的 404', async () => {
    env.TRAFFIC_EXPORT_TOKEN = '';
    resetSystemConfigCache();
    mockedListConfigRows.mockRejectedValue(new Error('db down'));
    const response = await request(createApp({ publicDir: null }))
      .get('/api/internal/traffic')
      .set(AUTH);

    expect(response.status).toBe(503);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({
      error: { code: 'SERVICE_UNAVAILABLE', message: '运行期配置暂不可用，请稍后再试' },
    });
  });

  it('当时间参数非法时应返回 400', async () => {
    const response = await request(createApp({ publicDir: null }))
      .get('/api/internal/traffic')
      .query({ from: 'yesterday' })
      .set(AUTH);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('BAD_REQUEST');
  });

  it('当跨度超过 7 天时应返回 422', async () => {
    const response = await request(createApp({ publicDir: null }))
      .get('/api/internal/traffic')
      .query({ from: '2026-12-01T00:00:00Z', to: '2026-12-18T00:00:00Z' })
      .set(AUTH);

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('UNPROCESSABLE_ENTITY');
  });

  it('当缺省时间参数时应采用最近 24 小时', async () => {
    const response = await request(createApp({ publicDir: null }))
      .get('/api/internal/traffic')
      .set(AUTH);

    expect(response.status).toBe(200);
    const from = Date.parse(response.body.range.from);
    const to = Date.parse(response.body.range.to);
    expect(to - from).toBe(24 * 3600 * 1000);
    expect(from % (3600 * 1000)).toBe(0);
    expect(to % (3600 * 1000)).toBe(0);
  });
});
