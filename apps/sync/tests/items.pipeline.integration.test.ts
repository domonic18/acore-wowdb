import { Redis } from 'ioredis';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ALL_TABLES } from '@acore-wowdb/db';

import { env } from '../src/config/env.js';
import { InMemoryDbcSource } from '../src/extractors/dbc/dbc-source.js';
import { createWorldDb, type WorldDbClient } from '../src/extractors/world-db.js';
import { migrateWowDb } from '../src/loaders/migrate.js';
import { createWowDb, type WowDbClient } from '../src/loaders/target-db.js';
import { VERSION_KEY_SUFFIX } from '../src/loaders/version-key.js';
import { runItemsSync } from '../src/pipelines/items.pipeline.js';
import { encodeWdbc, type WdbcCellInput } from './helpers/wdbc-builder.js';

const silentLogger = pino({ level: 'silent' });

function makeMiniItemDisplayInfoDbc(displayIds: readonly number[]): Buffer {
  const rows: WdbcCellInput[][] = displayIds.map((displayId) => {
    const fields: WdbcCellInput[] = new Array<WdbcCellInput>(25).fill(0);
    fields[0] = displayId;
    fields[5] = `INV_TestIcon_${displayId}`;
    return fields;
  });
  return encodeWdbc(rows, 25);
}

describe('items.pipeline 真实库集成测试', () => {
  let worldDb: WorldDbClient;
  let wowDb: WowDbClient;
  let redis: Redis | undefined;

  beforeAll(async () => {
    if (!env.WOWDB_PG_DATABASE.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_PG_DATABASE=${env.WOWDB_PG_DATABASE}`,
      );
    }
    worldDb = createWorldDb({
      host: env.ACORE_WORLD_MYSQL_HOST,
      port: env.ACORE_WORLD_MYSQL_PORT,
      user: env.ACORE_WORLD_MYSQL_USER,
      password: env.ACORE_WORLD_MYSQL_PASSWORD,
      database: env.ACORE_WORLD_MYSQL_DATABASE,
    });
    wowDb = createWowDb({
      host: env.WOWDB_PG_HOST,
      port: env.WOWDB_PG_PORT,
      user: env.WOWDB_PG_USER,
      password: env.WOWDB_PG_PASSWORD,
      database: env.WOWDB_PG_DATABASE,
    });
    if (env.REDIS_URL) {
      redis = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 2 });
      await redis.connect();
    }
  });

  afterAll(async () => {
    if (redis) {
      await redis.del(`${env.REDIS_KEY_PREFIX}${VERSION_KEY_SUFFIX}`);
      await redis.quit();
    }
    await worldDb.close();
    await wowDb.close();
  });

  it('当对真实 acore_world 前 200 件物品执行迁移与两次全流程切表时应原子切换、展开掉落并更新版本键', async () => {
    const migrateResult = await migrateWowDb(wowDb);
    expect(migrateResult.tableCount).toBe(ALL_TABLES.length);

    const sampleDisplays = await worldDb.query<{ displayid: number }>(
      'SELECT DISTINCT displayid FROM (SELECT displayid FROM item_template ORDER BY entry ASC LIMIT 200) t',
    );
    const dbcBuffer = makeMiniItemDisplayInfoDbc(sampleDisplays.map((row) => row.displayid));
    const dbcSource = new InMemoryDbcSource({ 'ItemDisplayInfo.dbc': dbcBuffer });

    const first = await runItemsSync(
      worldDb,
      wowDb,
      dbcSource,
      {
        limit: 200,
        targetEnv: 'staging',
        redisUrl: env.REDIS_URL,
        redisKeyPrefix: env.REDIS_KEY_PREFIX,
      },
      silentLogger,
    );

    expect(first.stats.items).toBe(200);
    expect(first.stats.search_index_items).toBe(200);
    expect(first.stats.loot_index).toBeGreaterThan(0);
    expect(first.stats.item_sources).toBeGreaterThan(0);
    expect(first.stats.icon_rate).toBe(1);

    const [counts] = await wowDb.query<{
      items: number;
      search: number;
      sources: number;
      loot: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_items) AS items,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'item') AS search,
         (SELECT COUNT(*) FROM wowdb_item_sources) AS sources,
         (SELECT COUNT(*) FROM wowdb_loot_index) AS loot`,
    );
    expect(Number(counts?.items)).toBe(200);
    expect(Number(counts?.search)).toBe(200);
    expect(Number(counts?.sources)).toBeGreaterThan(0);
    expect(Number(counts?.loot)).toBeGreaterThan(0);

    const [sampleItem] = await wowDb.query<{ icon: string }>(
      'SELECT icon FROM wowdb_items ORDER BY id ASC LIMIT 1',
    );
    expect(sampleItem?.icon).toMatch(/^inv_testicon_\d+$/);

    // 分解产物行（loot_type='disenchant'）只允许引用本次已入库的物品；--limit 模式下前 200 件不含分解材料，行数可为 0
    const [danglingDisenchant] = await wowDb.query<{ n: number }>(
      `SELECT COUNT(*) AS n FROM wowdb_loot_index l
        WHERE l.loot_type = 'disenchant'
          AND NOT EXISTS (SELECT 1 FROM wowdb_items i WHERE i.id = l.item_id)`,
    );
    expect(Number(danglingDisenchant?.n)).toBe(0);

    const [runRow] = await wowDb.query<{ status: string; sync_version: string }>(
      'SELECT status, sync_version FROM wowdb_sys_sync_runs WHERE id = $1',
      [first.runId],
    );
    expect(runRow).toEqual({ status: 'succeeded', sync_version: first.syncVersion });

    if (redis) {
      const published = await redis.get(`${env.REDIS_KEY_PREFIX}${VERSION_KEY_SUFFIX}`);
      expect(published).toBe(first.syncVersion);
    }

    const residual = await wowDb.query<{ name: string }>(
      `SELECT tablename AS name FROM pg_tables
         WHERE schemaname = current_schema() AND tablename ~ '__(next|old)$'
       UNION ALL
       SELECT indexname AS name FROM pg_indexes
         WHERE schemaname = current_schema() AND indexname ~ '__(next|old)$'
       UNION ALL
       SELECT sequencename AS name FROM pg_sequences
         WHERE schemaname = current_schema() AND sequencename ~ '__(next|old)$'`,
    );
    expect(residual).toHaveLength(0);

    // 二次切表验证幂等性与无残留影子表
    const second = await runItemsSync(
      worldDb,
      wowDb,
      dbcSource,
      {
        limit: 200,
        targetEnv: 'staging',
        redisUrl: env.REDIS_URL,
        redisKeyPrefix: env.REDIS_KEY_PREFIX,
      },
      silentLogger,
    );
    expect(second.stats.items).toBe(200);
    expect(second.runId).toBeGreaterThan(first.runId);
  });
});
