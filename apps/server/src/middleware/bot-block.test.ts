import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../config/env.js';
import { createApp } from '../app.js';
import * as systemConfigRepo from '../repositories/system-config.repo.js';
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

vi.mock('../repositories/system-config.repo.js', () => ({
  listSystemConfigRows: vi.fn(async () => []),
  upsertSystemConfigRow: vi.fn(),
  deleteSystemConfigRow: vi.fn(),
}));

vi.mock('../services/traffic.service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof TrafficService>();
  return { ...actual, recordTraffic: vi.fn(async () => undefined) };
});

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
/** 函数网关会把 Accept-Encoding 改写为 identity、其余头透传：这就是函数侧看到的真实浏览器请求 */
const BROWSER_HEADERS = {
  'accept-encoding': 'identity',
  'sec-fetch-mode': 'navigate',
  'accept-language': 'zh-CN,zh;q=0.9',
};

function recordedSamples() {
  return vi.mocked(recordTraffic).mock.calls.map(([sample]) => sample);
}

// vitest.config 默认旁路采集（单测零网络），本文件显式开启以验证被拒请求仍计入 bot 统计
beforeEach(() => {
  env.TRAFFIC_TRACK_ENABLED = true;
  resetSystemConfigCache();
  vi.mocked(recordTraffic).mockClear();
  vi.mocked(systemConfigRepo.listSystemConfigRows).mockResolvedValue([]);
});

afterEach(() => {
  env.TRAFFIC_TRACK_ENABLED = false;
  resetSystemConfigCache();
});

describe('blockDisguisedBots', () => {
  it('当 UA 自称 Chrome 但缺浏览器必带请求头时应回 403 FORBIDDEN 且仍按 bot 计数', async () => {
    const app = createApp({ publicDir: null });

    const bare = await request(app).get('/api/v1/site').set('user-agent', CHROME_UA);
    const noSecFetch = await request(app)
      .get('/api/v1/site')
      .set('user-agent', CHROME_UA)
      .set('accept-language', 'zh-CN');
    const page = await request(app)
      .get('/item/25')
      .set('user-agent', CHROME_UA)
      .set('sec-fetch-mode', 'navigate');
    await new Promise((resolve) => setTimeout(resolve, 0));

    for (const response of [bare, noSecFetch, page]) {
      expect(response.status).toBe(403);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body.error).toMatchObject({
        code: 'FORBIDDEN',
        message: expect.stringContaining('伪装浏览器'),
      });
    }
    // 403 体附带命中规则与函数侧观测值，便于对照客户端请求头排查误拦
    expect(bare.body.error.reasons).toEqual(['sec-fetch-mode', 'accept-language']);
    expect(bare.body.error.observed).toMatchObject({ secFetchMode: '', acceptLanguage: '' });
    expect(noSecFetch.body.error.reasons).toEqual(['sec-fetch-mode']);
    expect(page.body.error.reasons).toEqual(['accept-language']);
    expect(recordedSamples()).toHaveLength(3);
    for (const sample of recordedSamples()) {
      expect(sample).toMatchObject({ bot: true, status: 403 });
    }
  });

  it('当请求为自洽的浏览器请求头（含经网关改写 Accept-Encoding 的形态）、诚实爬虫或无 UA 时应放行', async () => {
    const app = createApp({ publicDir: null });

    const browser = await request(app)
      .get('/api/v1/site')
      .set('user-agent', CHROME_UA)
      .set(BROWSER_HEADERS);
    const directBrowser = await request(app)
      .get('/api/v1/site')
      .set('user-agent', CHROME_UA)
      .set({ ...BROWSER_HEADERS, 'accept-encoding': 'gzip, deflate, br, zstd' });
    const firefox = await request(app)
      .get('/api/v1/site')
      .set(
        'user-agent',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
      )
      .set('accept-language', 'zh-CN');
    const bot = await request(app).get('/api/v1/site').set('user-agent', 'Googlebot/2.1');
    const noUa = await request(app).get('/healthz');

    for (const response of [browser, directBrowser, firefox, bot, noUa]) {
      expect(response.status).toBe(200);
    }
  });

  it('当运行期配置 block_disguised_bots=false 时伪装请求应放行', async () => {
    vi.mocked(systemConfigRepo.listSystemConfigRows).mockResolvedValue([
      {
        key: 'block_disguised_bots',
        value: 'false',
        isSecret: false,
        updatedBy: '',
        updatedAt: new Date(),
      },
    ]);
    const app = createApp({ publicDir: null });

    const response = await request(app)
      .get('/api/v1/site')
      .set('user-agent', CHROME_UA)
      .set('accept-encoding', 'identity');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(response.status).toBe(200);
    expect(recordedSamples()[0]).toMatchObject({ bot: true, status: 200 });
  });
});
