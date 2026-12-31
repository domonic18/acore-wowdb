import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { trustEdgeClientIp } from './edge-origin.js';
import * as systemConfigRepo from '../repositories/system-config.repo.js';
import type { SystemConfigRow } from '../repositories/system-config.repo.js';
import { sha256Hex } from '../services/crypto-helpers.js';
import { getSystemConfig, resetSystemConfigCache } from '../services/system-config.service.js';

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
  env.EDGE_CLIENT_IP_HEADER = 'eo-client-ip';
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

/** 与 app.ts 同口径：先预热配置快照（生产由前置 cors 中间件完成），trust proxy 取 XFF 最左，再回显 req.ip */
function echoIpApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use((_req, _res, next) => {
    void getSystemConfig().then(() => next(), next);
  });
  app.use(trustEdgeClientIp);
  app.get('/probe', (req, res) => {
    res.json({ ip: req.ip ?? 'unknown' });
  });
  return app;
}

describe('trustEdgeClientIp', () => {
  const SPOOFED_XFF = '1.2.3.4';

  beforeEach(() => {
    listRows.mockResolvedValue([
      row('edge_origin_token_hash', sha256Hex(TOKEN), { isSecret: true }),
    ]);
  });

  it('当令牌匹配且 EO-Client-IP 合法时应以该 IP 覆盖可伪造的 XFF 最左', async () => {
    const res = await request(echoIpApp())
      .get('/probe')
      .set('x-forwarded-for', SPOOFED_XFF)
      .set('eo-client-ip', '203.0.113.7')
      .set('x-edge-origin-token', TOKEN)
      .expect(200);
    expect(res.body.ip).toBe('203.0.113.7');
  });

  it('当配置 Cloudflare 头时应只使用 CF-Connecting-IP，且仍以回源令牌为信任前提', async () => {
    env.EDGE_CLIENT_IP_HEADER = 'cf-connecting-ip';
    const res = await request(echoIpApp())
      .get('/probe')
      .set('x-forwarded-for', SPOOFED_XFF)
      .set('eo-client-ip', '203.0.113.8')
      .set('cf-connecting-ip', '203.0.113.9')
      .set('x-edge-origin-token', TOKEN)
      .expect(200);
    expect(res.body.ip).toBe('203.0.113.9');

    const rejected = await request(echoIpApp())
      .get('/probe')
      .set('x-forwarded-for', SPOOFED_XFF)
      .set('cf-connecting-ip', '203.0.113.9')
      .set('x-edge-origin-token', 'wrong-token')
      .expect(200);
    expect(rejected.body.ip).toBe(SPOOFED_XFF);
  });

  it.each([
    ['令牌不匹配', TOKEN, 'wrong-token', '203.0.113.7', SPOOFED_XFF],
    ['令牌缺失', TOKEN, '', '203.0.113.7', SPOOFED_XFF],
    ['EO-Client-IP 不是合法 IP', TOKEN, TOKEN, 'not-an-ip', SPOOFED_XFF],
    ['EO-Client-IP 缺失', TOKEN, TOKEN, '', SPOOFED_XFF],
    ['未配置回源令牌', '', 'anything', '203.0.113.7', SPOOFED_XFF],
  ])(
    '当%s时应保留 XFF 最左不覆盖',
    async (_label, storedHashInput, presentedToken, eoIp, expectedIp) => {
      listRows.mockResolvedValue(
        storedHashInput === ''
          ? []
          : [row('edge_origin_token_hash', sha256Hex(storedHashInput), { isSecret: true })],
      );
      const req = request(echoIpApp()).get('/probe').set('x-forwarded-for', SPOOFED_XFF);
      if (presentedToken !== '') {
        req.set('x-edge-origin-token', presentedToken);
      }
      if (eoIp !== '') {
        req.set('eo-client-ip', eoIp);
      }
      const res = await req.expect(200);
      expect(res.body.ip).toBe(expectedIp);
    },
  );
});
