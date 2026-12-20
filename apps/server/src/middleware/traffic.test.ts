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

/** 真实浏览器请求头（Chromium Sec-Fetch-* + Accept-Language）；函数网关会把 Accept-Encoding 改写为 identity，故不作判据 */
const BROWSER_HEADERS = {
  'accept-encoding': 'identity',
  'sec-fetch-mode': 'navigate',
  'accept-language': 'zh-CN,zh;q=0.9',
};

function browserRequest(app: ReturnType<typeof createApp>, path: string) {
  return request(app).get(path).set('user-agent', BROWSER_UA).set(BROWSER_HEADERS);
}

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
  it('当请求命中页面 / API / 静态路径时应按归类与响应状态计数，伪装浏览器的爬虫按 bot 计', async () => {
    const app = createApp({ publicDir: null });

    const page = await browserRequest(app, '/item/25');
    const api = await browserRequest(app, '/api/v1/site');
    const bot = await request(app).get('/api/v1/site').set('user-agent', 'Googlebot/2.1');
    const disguised = await request(app).get('/api/v1/site').set('user-agent', BROWSER_UA);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(page.status).toBe(404);
    expect(api.status).toBe(200);
    expect(bot.status).toBe(200);
    // 伪装浏览器的爬虫被 bot-block 中间件拒绝（403），但仍先经 trafficTracker 按 bot 计数
    expect(disguised.status).toBe(403);
    const samples = recordedSamples();
    expect(samples).toHaveLength(4);
    expect(samples[0]).toMatchObject({ kind: 'page', route: 'item', status: 404, bot: false });
    expect(samples[1]).toMatchObject({ kind: 'api', route: 'site', status: 200, bot: false });
    expect(samples[2]).toMatchObject({ kind: 'api', route: 'site', status: 200, bot: true });
    expect(samples[3]).toMatchObject({ kind: 'api', route: 'site', status: 403, bot: true });
    for (const sample of samples) {
      expect(sample.at).toBeInstanceOf(Date);
      expect(sample.ip).not.toContain('::ffff:');
    }
  });

  it('当请求为探活或内部导出端点时不应计数', async () => {
    const app = createApp({ publicDir: null });

    await request(app).get('/healthz');
    await browserRequest(app, '/api/internal/traffic');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(recordedSamples()).toHaveLength(0);
  });

  it('当统计开关关闭时任何请求都不计数', async () => {
    env.TRAFFIC_TRACK_ENABLED = false;
    resetSystemConfigCache();
    const app = createApp({ publicDir: null });

    await request(app).get('/healthz');
    await browserRequest(app, '/item/25');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(recordedSamples()).toHaveLength(0);
  });
});
