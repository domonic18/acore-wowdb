import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../config/env.js';
import { createApp } from '../app.js';
import { recordTraffic } from '../services/traffic.service.js';
import { resetSystemConfigCache } from '../services/system-config.service.js';
import type * as TrafficService from '../services/traffic.service.js';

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

vi.mock('../services/traffic.service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof TrafficService>();
  return { ...actual, recordTraffic: vi.fn(async () => undefined) };
});

const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function recordedSamples() {
  return vi.mocked(recordTraffic).mock.calls.map(([sample]) => sample);
}

// vitest.config 默认旁路采集（单测零网络），本文件显式开启验证采集行为
beforeEach(() => {
  env.TRAFFIC_TRACK_ENABLED = true;
  resetSystemConfigCache();
  vi.mocked(recordTraffic).mockClear();
});

afterEach(() => {
  env.TRAFFIC_TRACK_ENABLED = false;
  resetSystemConfigCache();
});

describe('trafficTracker', () => {
  it('当请求命中页面 / API / 静态路径时应按归类与响应状态计数', async () => {
    const app = createApp({ publicDir: null });

    const page = await request(app).get('/item/25').set('user-agent', BROWSER_UA);
    const api = await request(app).get('/api/v1/site').set('user-agent', BROWSER_UA);
    const bot = await request(app).get('/api/v1/site').set('user-agent', 'Googlebot/2.1');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(page.status).toBe(404);
    expect(api.status).toBe(200);
    expect(bot.status).toBe(200);
    const samples = recordedSamples();
    expect(samples).toHaveLength(3);
    expect(samples[0]).toMatchObject({ kind: 'page', route: 'item', status: 404, bot: false });
    expect(samples[1]).toMatchObject({ kind: 'api', route: 'site', status: 200, bot: false });
    expect(samples[2]).toMatchObject({ kind: 'api', route: 'site', status: 200, bot: true });
    for (const sample of samples) {
      expect(sample.at).toBeInstanceOf(Date);
      expect(sample.ip).not.toContain('::ffff:');
    }
  });

  it('当请求为探活或内部导出端点时不应计数', async () => {
    const app = createApp({ publicDir: null });

    await request(app).get('/healthz');
    await request(app).get('/api/internal/traffic').set('user-agent', BROWSER_UA);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(recordedSamples()).toHaveLength(0);
  });

  it('当统计开关关闭时任何请求都不计数', async () => {
    env.TRAFFIC_TRACK_ENABLED = false;
    resetSystemConfigCache();
    const app = createApp({ publicDir: null });

    await request(app).get('/healthz');
    await request(app).get('/item/25').set('user-agent', BROWSER_UA);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(recordedSamples()).toHaveLength(0);
  });
});
