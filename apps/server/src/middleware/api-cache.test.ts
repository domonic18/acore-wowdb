import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp } from '../app.js';
import { API_CACHE_MAX_AGE_SEC } from './api-cache.js';

vi.mock('../db/kysely.js', () => ({
  getDb: () => {
    throw new Error('unit test 无数据库');
  },
  closeDb: async () => undefined,
}));

vi.mock('../db/redis.js', () => ({
  getRedis: () => {
    throw new Error('unit test 无 Redis');
  },
  closeRedis: async () => undefined,
}));

vi.mock('../repositories/system-config.repo.js', () => ({
  listSystemConfigRows: vi.fn(async () => []),
  upsertSystemConfigRow: vi.fn(),
  deleteSystemConfigRow: vi.fn(),
}));

describe('apiCacheControl', () => {
  it('当 /api/v1 返回 200 时应发 public, max-age 让边缘缓存', async () => {
    const res = await request(createApp({ publicDir: null }))
      .get('/api/v1/site')
      .expect(200);

    expect(res.headers['cache-control']).toBe(`public, max-age=${API_CACHE_MAX_AGE_SEC}`);
  });

  it.each([
    ['未知路由 404', '/api/v1/no-such-route', 404],
    ['参数非法 400', '/api/v1/items/abc', 400],
  ])('当 /api/v1 返回%s时应发 no-store 防止边缘缓存错误', async (_label, path, status) => {
    const res = await request(createApp({ publicDir: null }))
      .get(path)
      .expect(status);

    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('当请求落在 /api/v1 之外时不应加缓存头', async () => {
    const res = await request(createApp({ publicDir: null }))
      .get('/healthz')
      .expect(200);

    expect(res.headers['cache-control']).toBeUndefined();
  });
});
