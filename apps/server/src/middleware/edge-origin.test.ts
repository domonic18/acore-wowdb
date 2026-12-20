import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../app.js';
import * as systemConfigRepo from '../repositories/system-config.repo.js';
import type { SystemConfigRow } from '../repositories/system-config.repo.js';
import { sha256Hex } from '../services/crypto-helpers.js';
import { resetSystemConfigCache } from '../services/system-config.service.js';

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

const listRows = vi.mocked(systemConfigRepo.listSystemConfigRows);
const TOKEN = 'edge-origin-token-0123456789abcdef';

function row(key: string, value: string, extra: Partial<SystemConfigRow> = {}): SystemConfigRow {
  return {
    key,
    value,
    isSecret: false,
    updatedBy: 'tester',
    updatedAt: new Date('2026-12-21T00:00:00Z'),
    ...extra,
  };
}

beforeEach(() => {
  resetSystemConfigCache();
  listRows.mockResolvedValue([]);
});

afterEach(() => {
  resetSystemConfigCache();
});

describe('requireEdgeOrigin', () => {
  it('当未配置回源令牌（默认）时应放行所有请求，带不带令牌头都一样', async () => {
    const app = createApp({ publicDir: null });

    await request(app).get('/api/v1/site').expect(200);
    await request(app).get('/api/v1/site').set('x-edge-origin-token', 'anything').expect(200);
    await request(app).get('/healthz').expect(200);
  });

  it('当配置了回源令牌时应拒绝无头 / 错令牌的请求，只放行匹配的请求与 /healthz', async () => {
    listRows.mockResolvedValue([
      row('edge_origin_token_hash', sha256Hex(TOKEN), { isSecret: true }),
    ]);
    const app = createApp({ publicDir: null });

    const missing = await request(app).get('/api/v1/site').expect(403);
    expect(missing.body.error.code).toBe('FORBIDDEN');
    expect(missing.headers['cache-control']).toBe('no-store');
    await request(app).get('/api/v1/site').set('x-edge-origin-token', 'wrong-token').expect(403);
    await request(app).get('/item/25').set('x-edge-origin-token', 'wrong-token').expect(403);

    await request(app).get('/api/v1/site').set('x-edge-origin-token', TOKEN).expect(200);
    await request(app).get('/healthz').expect(200);
  });

  it('当库中哈希非法时应回落为不校验而不是拒绝全部请求', async () => {
    listRows.mockResolvedValue([row('edge_origin_token_hash', 'not-a-hash', { isSecret: true })]);
    const app = createApp({ publicDir: null });

    await request(app).get('/api/v1/site').expect(200);
  });
});
