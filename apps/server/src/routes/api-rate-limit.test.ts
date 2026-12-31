import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../app.js';
import { getReadyRedis } from '../db/redis.js';
import * as systemConfigRepo from '../repositories/system-config.repo.js';
import { resetSystemConfigCache } from '../services/system-config.service.js';

vi.mock('../db/kysely.js', () => ({
  getDb: () => {
    throw new Error('业务查询不应在限流后执行');
  },
  closeDb: async () => undefined,
}));

vi.mock('../db/redis.js', () => ({
  getRedis: vi.fn(),
  getReadyRedis: vi.fn(),
  closeRedis: async () => undefined,
}));

vi.mock('../repositories/system-config.repo.js', () => ({
  listSystemConfigRows: vi.fn(),
  upsertSystemConfigRow: vi.fn(),
  deleteSystemConfigRow: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(systemConfigRepo.listSystemConfigRows).mockResolvedValue([
    {
      key: 'api_ip_rpm',
      value: '1',
      isSecret: false,
      updatedBy: 'tester',
      updatedAt: new Date('2026-12-31T00:00:00Z'),
    },
  ]);
  const exec = vi.fn().mockResolvedValue([
    [null, 2],
    [null, 1],
  ]);
  vi.mocked(getReadyRedis).mockResolvedValue({
    multi: () => ({
      incr: () => ({
        expire: () => ({ exec }),
      }),
    }),
  } as unknown as never);
  resetSystemConfigCache();
});

afterEach(() => {
  resetSystemConfigCache();
});

describe('普通只读 API 限流', () => {
  it('超过运行期上限时应在业务查询前返回 429，且错误不可被边缘缓存', async () => {
    const response = await request(createApp({ publicDir: null }))
      .get('/api/v1/items/25')
      .expect(429);

    expect(response.body.error).toMatchObject({
      code: 'RATE_LIMITED',
      retryAfterSec: expect.any(Number),
    });
    expect(response.headers['retry-after']).toBeDefined();
    expect(response.headers['cache-control']).toBe('no-store');
  });
});
