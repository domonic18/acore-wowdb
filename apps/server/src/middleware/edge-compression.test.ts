import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as systemConfigRepo from '../repositories/system-config.repo.js';
import type { SystemConfigRow } from '../repositories/system-config.repo.js';
import { sha256Hex } from '../services/crypto-helpers.js';
import { getSystemConfig, resetSystemConfigCache } from '../services/system-config.service.js';
import { edgeCompression } from './edge-compression.js';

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
const LARGE = { filler: 'x'.repeat(2048) };
const SMALL = { ok: true };

/** 与 app.ts 同口径：先预热配置快照，再经 edgeCompression 回显 JSON */
function gzipApp() {
  const app = express();
  app.use((_req, _res, next) => {
    void getSystemConfig().then(() => next(), next);
  });
  app.use(edgeCompression);
  app.get('/large', (_req, res) => {
    res.json(LARGE);
  });
  app.get('/small', (_req, res) => {
    res.json(SMALL);
  });
  return app;
}

function hashRow(value: string): SystemConfigRow {
  return {
    key: 'edge_origin_token_hash',
    value,
    isSecret: true,
    updatedBy: 'tester',
    updatedAt: new Date('2026-12-21T00:00:00Z'),
  };
}

beforeEach(() => {
  resetSystemConfigCache();
  listRows.mockResolvedValue([hashRow(sha256Hex(TOKEN))]);
});

afterEach(() => {
  resetSystemConfigCache();
});

describe('edgeCompression', () => {
  it('当令牌匹配时应无视网关改写的 identity 无条件 gzip 且内容完整', async () => {
    const res = await request(gzipApp())
      .get('/large')
      .set('accept-encoding', 'identity')
      .set('x-edge-origin-token', TOKEN)
      .expect(200);

    expect(res.headers['content-encoding']).toBe('gzip');
    expect(res.headers['content-length']).toBeUndefined();
    expect(String(res.headers.vary)).toContain('Accept-Encoding');
    expect(res.body).toEqual(LARGE);
  });

  it.each([
    ['令牌不匹配', 'wrong-token', 'large'],
    ['令牌缺失', '', 'large'],
    ['响应体不足 1KB', TOKEN, 'small'],
  ])('当%s时应保持 identity 不压缩', async (_label, token, path) => {
    const req = request(gzipApp()).get(`/${path}`).set('accept-encoding', 'identity');
    if (token !== '') {
      req.set('x-edge-origin-token', token);
    }
    const res = await req.expect(200);

    expect(res.headers['content-encoding']).toBeUndefined();
    expect(res.body).toEqual(path === 'large' ? LARGE : SMALL);
  });

  it('当未配置回源令牌时即使带令牌头也应保持 identity', async () => {
    listRows.mockResolvedValue([]);
    const res = await request(gzipApp())
      .get('/large')
      .set('accept-encoding', 'identity')
      .set('x-edge-origin-token', TOKEN)
      .expect(200);

    expect(res.headers['content-encoding']).toBeUndefined();
    expect(res.body).toEqual(LARGE);
  });
});
