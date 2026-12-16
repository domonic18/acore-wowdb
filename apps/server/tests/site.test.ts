import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';

// 降级路径：数据库与 Redis 都不可用时仍要返回构建信息，数据侧字段置 null
vi.mock('../src/db/kysely.js', () => ({
  getDb: () => {
    throw new Error('unit test 无数据库');
  },
  closeDb: async () => undefined,
}));

vi.mock('../src/db/redis.js', () => ({
  getRedis: () => {
    throw new Error('unit test 无 Redis');
  },
  closeRedis: async () => undefined,
}));

describe('GET /api/v1/site', () => {
  it('当数据库与 Redis 不可用时应返回构建信息并把数据侧字段降级为 null', async () => {
    const response = await request(createApp({ publicDir: null })).get('/api/v1/site');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      version: '0.1.0-test',
      buildSha: 'test',
      buildTime: '1970-01-01T00:00:00Z',
      dataUpdatedAt: null,
      dataVersion: null,
      stats: {
        items: null,
        npcs: null,
        zones: null,
        objects: null,
        quests: null,
        spells: null,
        mounts: null,
        itemSets: null,
        achievements: null,
        factions: null,
        skills: null,
        events: null,
        titles: null,
        currencies: null,
        sounds: null,
      },
    });
  });
});
