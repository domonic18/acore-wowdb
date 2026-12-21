import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../config/env.js';
import { createApp } from '../app.js';
import * as systemConfigRepo from '../repositories/system-config.repo.js';
import { resetSystemConfigCache } from '../services/system-config.service.js';
import { recordBusinessEvent } from '../services/traffic-business.service.js';

vi.mock('../db/kysely.js', () => ({
  getDb: () => {
    throw new Error('unit test 无数据库');
  },
  closeDb: async () => undefined,
}));

// 限速 fail-open（getReadyRedis 抛错放行）；业务写入本身已被 mock
vi.mock('../db/redis.js', () => ({
  getRedis: () => {
    throw new Error('unit test 无 Redis');
  },
  getReadyRedis: async () => {
    throw new Error('unit test 无 Redis');
  },
  closeRedis: async () => undefined,
}));

vi.mock('../repositories/system-config.repo.js', () => ({
  listSystemConfigRows: vi.fn(async () => []),
  upsertSystemConfigRow: vi.fn(),
  deleteSystemConfigRow: vi.fn(),
}));

vi.mock('../services/traffic-business.service.js', () => ({
  recordBusinessEvent: vi.fn(async () => undefined),
  exportBusinessTraffic: vi.fn(),
}));

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
const BROWSER_HEADERS = {
  'accept-encoding': 'identity',
  'sec-fetch-mode': 'navigate',
  'accept-language': 'zh-CN,zh;q=0.9',
};

const mockedRecord = vi.mocked(recordBusinessEvent);

function browser(app: ReturnType<typeof createApp>) {
  return request(app).post('/api/v1/beacon').set('user-agent', CHROME_UA).set(BROWSER_HEADERS);
}

beforeEach(() => {
  env.TRAFFIC_TRACK_ENABLED = true;
  resetSystemConfigCache();
  mockedRecord.mockClear();
  vi.mocked(systemConfigRepo.listSystemConfigRows).mockResolvedValue([]);
});

afterEach(() => {
  env.TRAFFIC_TRACK_ENABLED = false;
  resetSystemConfigCache();
});

describe('POST /api/v1/beacon', () => {
  it('当浏览器上报页面时应回 204 no-store 并记录页面事件（IP 已归一化）', async () => {
    const response = await browser(createApp({ publicDir: null })).send({
      type: 'page',
      path: '/item/19019',
    });

    expect(response.status).toBe(204);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(mockedRecord).toHaveBeenCalledTimes(1);
    expect(mockedRecord).toHaveBeenCalledWith({
      type: 'page',
      path: '/item/19019',
      at: expect.any(Date),
      ip: '127.0.0.1',
    });
  });

  it('当浏览器上报搜索时应回 204 并记录搜索事件含无结果标记', async () => {
    const response = await browser(createApp({ publicDir: null })).send({
      type: 'search',
      q: '灰烬使者',
      empty: true,
    });

    expect(response.status).toBe(204);
    expect(mockedRecord).toHaveBeenCalledWith({
      type: 'search',
      term: '灰烬使者',
      empty: true,
      at: expect.any(Date),
      ip: '127.0.0.1',
    });
  });

  it.each([
    ['缺 type', { path: '/' }],
    ['未知 type', { type: 'click', path: '/' }],
    ['page 缺 path', { type: 'page' }],
    ['page 空 path', { type: 'page', path: '' }],
    ['page 超长 path', { type: 'page', path: '/'.padEnd(513, 'a') }],
    ['search 缺 q', { type: 'search', empty: false }],
    ['search 空 q', { type: 'search', q: '', empty: false }],
    ['search 超长 q', { type: 'search', q: 'a'.repeat(201), empty: false }],
    ['search empty 非布尔', { type: 'search', q: 'a', empty: 'yes' }],
  ])('当请求体为 %s 时应回 400 且不写统计', async (_label, payload) => {
    const response = await browser(createApp({ publicDir: null })).send(payload);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('BAD_REQUEST');
    expect(mockedRecord).not.toHaveBeenCalled();
  });

  it('当请求体不是合法 JSON 时应回 400 且不写统计', async () => {
    const response = await browser(createApp({ publicDir: null }))
      .set('content-type', 'application/json')
      .send('{not json');

    expect(response.status).toBe(400);
    expect(mockedRecord).not.toHaveBeenCalled();
  });

  it.each([
    ['爬虫词表 UA', 'Googlebot/2.1'],
    ['空 UA', ''],
  ])('当 UA 为 %s 时应静默回 204 且不写统计', async (_label, ua) => {
    const requestBuilder = request(createApp({ publicDir: null })).post('/api/v1/beacon');
    const response = await (
      ua === '' ? requestBuilder : requestBuilder.set('user-agent', ua).set(BROWSER_HEADERS)
    ).send({ type: 'page', path: '/' });

    expect(response.status).toBe(204);
    expect(mockedRecord).not.toHaveBeenCalled();
  });

  it('当 UA 自称 Chrome 但缺浏览器请求头时应被伪装拦截回 403 且不写统计', async () => {
    const response = await request(createApp({ publicDir: null }))
      .post('/api/v1/beacon')
      .set('user-agent', CHROME_UA)
      .set('accept-encoding', 'identity')
      .send({ type: 'page', path: '/' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
    expect(mockedRecord).not.toHaveBeenCalled();
  });

  it('当运行期配置 traffic_track_enabled=false 时应回 204 且不写统计', async () => {
    vi.mocked(systemConfigRepo.listSystemConfigRows).mockResolvedValue([
      {
        key: 'traffic_track_enabled',
        value: 'false',
        isSecret: false,
        updatedBy: '',
        updatedAt: new Date(),
      },
    ]);
    const response = await browser(createApp({ publicDir: null })).send({
      type: 'page',
      path: '/',
    });

    expect(response.status).toBe(204);
    expect(mockedRecord).not.toHaveBeenCalled();
  });
});
