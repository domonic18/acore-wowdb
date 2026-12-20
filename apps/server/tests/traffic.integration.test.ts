import type { TrafficExport } from '@acore-wowdb/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { closeRedis, getRedis } from '../src/db/redis.js';
import { resetSystemConfigCache } from '../src/services/system-config.service.js';

const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
/** 真实浏览器请求头（函数网关会把 Accept-Encoding 改写为 identity，不作判据）；缺 Sec-Fetch-Mode / Accept-Language 的浏览器 UA 会被 bot-block 拒绝 */
const BROWSER_HEADERS = {
  'accept-encoding': 'identity',
  'sec-fetch-mode': 'navigate',
  'accept-language': 'zh-CN,zh;q=0.9',
};
const TOKEN = 'integration-traffic-token';
const HOUR_MS = 3_600_000;
const RETENTION_SEC = 35 * 24 * 3_600;

const originalTrack = env.TRAFFIC_TRACK_ENABLED;
const originalToken = env.TRAFFIC_EXPORT_TOKEN;
const app = createApp({ publicDir: null });

function hourKeyOf(date: Date): string {
  return date.toISOString().slice(0, 13).replace(/[-T:]/g, '');
}

function hourStartOf(hourKey: string): Date {
  return new Date(
    `${hourKey.slice(0, 4)}-${hourKey.slice(4, 6)}-${hourKey.slice(6, 8)}T${hourKey.slice(8, 10)}:00:00.000Z`,
  );
}

function hourRedisKey(hourKey: string): string {
  return `${env.REDIS_KEY_PREFIX}traffic:h:${hourKey}`;
}

async function clearTrafficKeys(): Promise<void> {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  const keys = await redis.keys(`${env.REDIS_KEY_PREFIX}traffic:*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}

// 采集在响应 finish 后逐条异步落 Redis，轮询直到期望字段全部到位
async function waitForHourFields(
  hourKey: string,
  expected: Record<string, string>,
): Promise<Record<string, string>> {
  const redis = getRedis();
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const hash = await redis.hgetall(hourRedisKey(hourKey));
    if (Object.entries(expected).every(([field, value]) => hash[field] === value)) {
      return hash;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`等待流量小时桶 ${hourRedisKey(hourKey)} 达到 ${JSON.stringify(expected)} 超时`);
}

describe('访问统计采集与导出（真实 Redis）', () => {
  beforeAll(async () => {
    env.TRAFFIC_TRACK_ENABLED = true;
    env.TRAFFIC_EXPORT_TOKEN = TOKEN;
    resetSystemConfigCache();
    await clearTrafficKeys();
  });

  afterAll(async () => {
    await clearTrafficKeys();
    env.TRAFFIC_TRACK_ENABLED = originalTrack;
    env.TRAFFIC_EXPORT_TOKEN = originalToken;
    resetSystemConfigCache();
    await closeRedis();
  });

  it('当请求被采集时应写入小时桶与日 UV 并可经导出端点读回', async () => {
    const hourKey = hourKeyOf(new Date());

    const first = await request(app)
      .get('/api/v1/site')
      .set('user-agent', BROWSER_UA)
      .set(BROWSER_HEADERS);
    const second = await request(app)
      .get('/api/v1/site')
      .set('user-agent', BROWSER_UA)
      .set(BROWSER_HEADERS);
    const bot = await request(app).get('/api/v1/site').set('user-agent', 'Googlebot/2.1');
    const disguised = await request(app).get('/api/v1/site').set('user-agent', BROWSER_UA);
    await request(app).get('/healthz');
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(bot.status).toBe(200);
    expect(disguised.status).toBe(403);

    const hash = await waitForHourFields(hourKey, {
      'api|site|2|0': '2',
      'api|site|2|1': '1',
      'api|site|4|1': '1',
    });
    expect(Object.keys(hash).some((field) => field.endsWith('|healthz'))).toBe(false);

    const from = hourStartOf(hourKey);
    const res = await request(app)
      .get('/api/internal/traffic')
      .query({ from: from.toISOString(), to: new Date(from.getTime() + HOUR_MS).toISOString() })
      .set('Authorization', `Bearer ${TOKEN}`);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');

    const payload = res.body as TrafficExport;
    expect(payload.version).toBe(1);
    expect(payload.service).toBe('acore-wowdb');
    const bucket = payload.hours.find((item) => item.hour === from.toISOString());
    expect(bucket).toBeDefined();
    expect(bucket?.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'api', route: 'site', status: 2, bot: false, pv: 2 }),
        expect.objectContaining({ kind: 'api', route: 'site', status: 2, bot: true, pv: 1 }),
        expect.objectContaining({ kind: 'api', route: 'site', status: 4, bot: true, pv: 1 }),
      ]),
    );
    expect(payload.days).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'api', route: '*', bot: false, uv: 1 }),
        expect.objectContaining({ kind: 'api', route: '*', bot: true, uv: 1 }),
      ]),
    );

    const ttl = await getRedis().ttl(hourRedisKey(hourKey));
    expect(ttl).toBeGreaterThan(RETENTION_SEC - 60);
    expect(ttl).toBeLessThanOrEqual(RETENTION_SEC);
  });
});
