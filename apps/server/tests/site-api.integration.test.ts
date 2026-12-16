import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { closeDb, getDb } from '../src/db/kysely.js';
import { closeRedis, getRedis } from '../src/db/redis.js';
import { resetCacheVersionForTest } from '../src/services/cache.service.js';

const TEST_SYNC_VERSIONS = [
  'site-test-items',
  'site-test-npcs',
  'site-test-zones',
  'site-test-objects',
  'site-test-quests',
  'site-test-spells',
  'site-test-dict',
  'site-test-failed',
  'site-test-limited',
  'site-test-production',
];

interface SyncRunSeed {
  readonly sync_version: string;
  readonly target_env: 'staging' | 'production';
  readonly status: 'running' | 'succeeded' | 'failed';
  readonly stats: Record<string, unknown>;
  readonly finishedAt: string;
}

// 插入顺序即自增 id 顺序，必须与 finishedAt 时间顺序一致（服务端按 id 倒序取最新行）
const SEEDS: readonly SyncRunSeed[] = [
  {
    sync_version: 'site-test-npcs',
    target_env: 'staging',
    status: 'succeeded',
    stats: { creatures: 60, spawns: 500, limited: false },
    finishedAt: '2999-01-01T00:01:00.000Z',
  },
  {
    sync_version: 'site-test-zones',
    target_env: 'staging',
    status: 'succeeded',
    stats: { zones: 2307, zones_name_zh_rate: 0.999 },
    finishedAt: '2999-01-01T00:01:20.000Z',
  },
  {
    sync_version: 'site-test-objects',
    target_env: 'staging',
    status: 'succeeded',
    stats: { objects: 21583, spawns: 96788 },
    finishedAt: '2999-01-01T00:01:30.000Z',
  },
  {
    sync_version: 'site-test-quests',
    target_env: 'staging',
    status: 'succeeded',
    stats: { quests: 9470, relations: 60216 },
    finishedAt: '2999-01-01T00:01:40.000Z',
  },
  {
    sync_version: 'site-test-spells',
    target_env: 'staging',
    status: 'succeeded',
    stats: { spells: 50067, mounts: 450, trainers: 6417, recipes: 2450 },
    finishedAt: '2999-01-01T00:01:50.000Z',
  },
  {
    sync_version: 'site-test-dict',
    target_env: 'staging',
    status: 'succeeded',
    stats: {
      item_sets: 475,
      achievements: 1817,
      factions: 401,
      skill_lines: 150,
      events: 181,
      titles: 145,
      currencies: 27,
    },
    finishedAt: '2999-01-01T00:01:55.000Z',
  },
  {
    sync_version: 'site-test-items',
    target_env: 'staging',
    status: 'succeeded',
    stats: { items: 100, search_index_items: 100, limited: false },
    finishedAt: '2999-01-01T00:02:00.000Z',
  },
  {
    sync_version: 'site-test-failed',
    target_env: 'staging',
    status: 'failed',
    stats: { items: 999, limited: false },
    finishedAt: '2999-01-01T00:03:00.000Z',
  },
  {
    sync_version: 'site-test-limited',
    target_env: 'staging',
    status: 'succeeded',
    stats: { items: 7, limited: true },
    finishedAt: '2999-01-01T00:04:00.000Z',
  },
  {
    sync_version: 'site-test-production',
    target_env: 'production',
    status: 'succeeded',
    stats: { items: 888, limited: false },
    finishedAt: '2999-01-01T00:05:00.000Z',
  },
];

function toRow(seed: SyncRunSeed) {
  const at = new Date(seed.finishedAt);
  return {
    sync_version: seed.sync_version,
    target_env: seed.target_env,
    status: seed.status,
    source_world_anchor: 'site-test',
    dbc_fingerprint: 'site-test',
    stats_json: JSON.stringify(seed.stats),
    duration_ms: 1,
    started_at: at,
    finished_at: at,
  };
}

describe('GET /api/v1/site 真实库与 Redis 集成测试', () => {
  const app = createApp({ publicDir: null });

  beforeAll(async () => {
    if (!env.WOWDB_MYSQL_DATABASE.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_MYSQL_DATABASE=${env.WOWDB_MYSQL_DATABASE}`,
      );
    }

    resetCacheVersionForTest();
    const redis = getRedis();
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const keys = await redis.keys(`${env.REDIS_KEY_PREFIX}*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
    await redis.set(`${env.REDIS_KEY_PREFIX}version`, 'site-test-v1');

    const db = getDb();
    await db
      .deleteFrom('wowdb_sys_sync_runs')
      .where('sync_version', 'in', TEST_SYNC_VERSIONS)
      .execute();
    await db.insertInto('wowdb_sys_sync_runs').values(SEEDS.map(toRow)).execute();
  });

  afterAll(async () => {
    await getDb()
      .deleteFrom('wowdb_sys_sync_runs')
      .where('sync_version', 'in', TEST_SYNC_VERSIONS)
      .execute();
    await closeDb();
    await closeRedis();
  });

  it('当存在本环境的全量同步行时应合并各分区计数并取最新成功时间为数据更新时间', async () => {
    const response = await request(app).get('/api/v1/site');

    expect(response.status).toBe(200);
    // 构建三元组来自进程 env（集成测试经 .env 注入，值不固定），数据侧才是本用例的断言重点
    expect(response.body).toEqual({
      version: env.APP_VERSION,
      buildSha: env.BUILD_SHA,
      buildTime: env.BUILD_TIME,
      dataUpdatedAt: '2999-01-01T00:02:00.000Z',
      dataVersion: 'site-test-items',
      stats: {
        items: 100,
        npcs: 60,
        zones: 2307,
        objects: 21583,
        quests: 9470,
        spells: 50067,
        mounts: 450,
        itemSets: 475,
        achievements: 1817,
        factions: 401,
        skills: 150,
        events: 181,
        titles: 145,
        currencies: 27,
        sounds: null,
      },
    });
  });

  it('当再次请求时应命中缓存并返回相同结果', async () => {
    const first = await request(app).get('/api/v1/site');
    const second = await request(app).get('/api/v1/site');

    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
  });
});
