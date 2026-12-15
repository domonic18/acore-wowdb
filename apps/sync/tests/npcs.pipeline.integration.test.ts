import { Redis } from 'ioredis';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { env } from '../src/config/env.js';
import { InMemoryDbcSource } from '../src/extractors/dbc/dbc-source.js';
import { createWorldDb, type WorldDbClient } from '../src/extractors/world-db.js';
import { migrateWowDb } from '../src/loaders/migrate.js';
import { createWowDb, type WowDbClient } from '../src/loaders/target-db.js';
import { VERSION_KEY_SUFFIX } from '../src/loaders/version-key.js';
import { runItemsSync } from '../src/pipelines/items.pipeline.js';
import { runNpcsSync } from '../src/pipelines/npcs.pipeline.js';
import { encodeWdbc, type WdbcCellInput } from './helpers/wdbc-builder.js';

const silentLogger = pino({ level: 'silent' });
const LIMIT = 200;
// sync_version = 秒级时间戳 + 输入摘要，与 items.pipeline 用例同秒同输入会撞 uk_sync_version，故这里改 limit 与图标串
const ITEM_LIMIT = 150;

function makeMiniItemDisplayInfoDbc(displayIds: readonly number[]): Buffer {
  const rows: WdbcCellInput[][] = displayIds.map((displayId) => {
    const fields: WdbcCellInput[] = new Array<WdbcCellInput>(25).fill(0);
    fields[0] = displayId;
    fields[5] = `INV_NpcCarry_${displayId}`;
    return fields;
  });
  return encodeWdbc(rows, 25);
}

/** 本服 DBC 为 locale 展开版：16 个 locale 字段 + mask，仅 zhCN（index 4）有值 */
function locstring(zhCn: string): WdbcCellInput[] {
  return ['', '', '', '', zhCn, ...Array.from({ length: 11 }, () => ''), 16712190];
}

describe('npcs.pipeline 真实库集成测试', () => {
  let worldDb: WorldDbClient;
  let wowDb: WowDbClient;
  let redis: Redis | undefined;

  beforeAll(async () => {
    if (!env.WOWDB_MYSQL_DATABASE.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_MYSQL_DATABASE=${env.WOWDB_MYSQL_DATABASE}`,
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
      host: env.WOWDB_MYSQL_HOST,
      port: env.WOWDB_MYSQL_PORT,
      user: env.WOWDB_MYSQL_USER,
      password: env.WOWDB_MYSQL_PASSWORD,
      database: env.WOWDB_MYSQL_DATABASE,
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

  it('当先物品后 NPC 各执行限量同步时应保留另一实体检索行、解析 DBC 名称与图标并原子切表', async () => {
    const migrateResult = await migrateWowDb(wowDb);
    expect(migrateResult.tableCount).toBe(35);

    // 物品先行：为 NPC 管道制造真实的 carry-over 来源（item 检索行）
    const sampleDisplays = await worldDb.query<{ displayid: number }>(
      'SELECT DISTINCT displayid FROM (SELECT displayid FROM item_template ORDER BY entry ASC LIMIT ?) t',
      [ITEM_LIMIT],
    );
    await runItemsSync(
      worldDb,
      wowDb,
      new InMemoryDbcSource({
        'ItemDisplayInfo.dbc': makeMiniItemDisplayInfoDbc(sampleDisplays.map((r) => r.displayid)),
      }),
      {
        limit: ITEM_LIMIT,
        targetEnv: 'staging',
        redisUrl: env.REDIS_URL,
        redisKeyPrefix: env.REDIS_KEY_PREFIX,
      },
      silentLogger,
    );
    const [itemSearchBefore] = await wowDb.query<{ n: number }>(
      "SELECT COUNT(*) AS n FROM wowdb_search_index WHERE entity_type = 'item'",
    );
    expect(Number(itemSearchBefore?.n)).toBe(ITEM_LIMIT);

    // 迷你 DBC 的 ID 取自真实源库在限量范围内出现最多的类型 / 家族与首个模板的模型，避免依赖固定分布
    const [maxEntryRow] = await worldDb.query<{ max_entry: number }>(
      'SELECT MAX(entry) AS max_entry FROM (SELECT entry FROM creature_template ORDER BY entry ASC LIMIT 200) t',
    );
    const maxEntry = Number(maxEntryRow?.max_entry ?? 0);
    const [typeRow] = await worldDb.query<{ type: number }>(
      'SELECT type FROM creature_template WHERE entry <= ? AND type > 0 GROUP BY type ORDER BY COUNT(*) DESC, type ASC LIMIT 1',
      [maxEntry],
    );
    const [familyRow] = await worldDb.query<{ family: number }>(
      'SELECT family FROM creature_template WHERE entry <= ? AND family > 0 GROUP BY family ORDER BY COUNT(*) DESC, family ASC LIMIT 1',
      [maxEntry],
    );
    const [displayRow] = await worldDb.query<{ CreatureDisplayID: number }>(
      'SELECT m.CreatureDisplayID FROM creature_template_model m WHERE m.CreatureID = (SELECT MIN(entry) FROM creature_template) ORDER BY m.Idx ASC LIMIT 1',
    );
    const typeId = Number(typeRow?.type ?? 0);
    const familyId = Number(familyRow?.family ?? 0);
    const displayId = Number(displayRow?.CreatureDisplayID ?? 0);
    expect(typeId).toBeGreaterThan(0);
    expect(familyId).toBeGreaterThan(0);
    expect(displayId).toBeGreaterThan(0);

    const dbcSource = new InMemoryDbcSource({
      CreatureDisplayInfo: encodeWdbc([
        [
          displayId,
          100,
          0,
          0,
          { float: 1 },
          255,
          'tex1',
          '',
          '',
          'Spell_Nature_Web',
          { int32: 1 },
          0,
          0,
          0,
          0,
          0,
        ],
      ]),
      CreatureFamily: encodeWdbc([
        [
          familyId,
          { float: 0.7 },
          1,
          { float: 1 },
          60,
          208,
          270,
          1,
          0,
          23,
          ...locstring('测试家族'),
          'Interface\\Icons\\Test_Icon',
        ],
      ]),
      CreatureType: encodeWdbc([[typeId, ...locstring('测试类型'), 0]]),
    });

    const options = {
      limit: LIMIT,
      targetEnv: 'staging' as const,
      redisUrl: env.REDIS_URL,
      redisKeyPrefix: env.REDIS_KEY_PREFIX,
    };

    const first = await runNpcsSync(worldDb, wowDb, dbcSource, options, silentLogger);

    expect(first.stats.creatures).toBe(LIMIT);
    expect(first.stats.search_index_npcs).toBe(LIMIT);
    expect(first.stats.spawn_orphans).toBe(0);
    expect(first.stats.spawn_duplicate_keys).toBe(0);
    const spawnCount = Number(first.stats.spawns);

    const [counts] = await wowDb.query<{
      creatures: number;
      spawns: number;
      search_npc: number;
      search_item: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_creatures) AS creatures,
         (SELECT COUNT(*) FROM wowdb_spawns) AS spawns,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'npc') AS search_npc,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'item') AS search_item`,
    );
    expect(Number(counts?.creatures)).toBe(LIMIT);
    expect(Number(counts?.spawns)).toBe(spawnCount);
    expect(Number(counts?.search_npc)).toBe(LIMIT);
    // carry-over：NPC 重建检索表后，物品检索行必须原样保留
    expect(Number(counts?.search_item)).toBe(Number(itemSearchBefore?.n));

    const [firstCreature] = await wowDb.query<{ icon: string; display_id: number }>(
      'SELECT icon, display_id FROM wowdb_creatures ORDER BY id ASC LIMIT 1',
    );
    expect(firstCreature?.display_id).toBe(displayId);
    expect(firstCreature?.icon).toBe('spell_nature_web');

    const [named] = await wowDb.query<{ type_n: number; family_n: number; family_icon_n: number }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_creatures WHERE JSON_UNQUOTE(JSON_EXTRACT(detail_json, '$.typeNameZh')) = '测试类型') AS type_n,
         (SELECT COUNT(*) FROM wowdb_creatures WHERE JSON_UNQUOTE(JSON_EXTRACT(detail_json, '$.familyNameZh')) = '测试家族') AS family_n,
         (SELECT COUNT(*) FROM wowdb_creatures WHERE icon = 'test_icon') AS family_icon_n`,
    );
    expect(Number(named?.type_n)).toBeGreaterThan(0);
    expect(Number(named?.family_n)).toBeGreaterThan(0);
    expect(Number(named?.family_icon_n)).toBeGreaterThan(0);

    const [runRow] = await wowDb.query<{ status: string; sync_version: string }>(
      'SELECT status, sync_version FROM wowdb_sys_sync_runs WHERE id = ?',
      [first.runId],
    );
    expect(runRow).toEqual({ status: 'succeeded', sync_version: first.syncVersion });

    if (redis) {
      const published = await redis.get(`${env.REDIS_KEY_PREFIX}${VERSION_KEY_SUFFIX}`);
      expect(published).toBe(first.syncVersion);
    }

    const residual = await wowDb.query<{ table_name: string }>(
      `SELECT TABLE_NAME AS table_name FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND (TABLE_NAME LIKE '%\\_\\_next' OR TABLE_NAME LIKE '%\\_\\_old')`,
    );
    expect(residual).toHaveLength(0);

    // 二次切表验证幂等：carry-over 行数在守卫中比对通过且无残留影子表
    // 版本号 = 秒级时间戳 + 输入摘要，限量同步 1 秒内即跑完，同输入须等到下一秒再跑以免撞 uk_sync_version
    await new Promise((resolve) => setTimeout(resolve, 1000 - (Date.now() % 1000) + 50));
    const second = await runNpcsSync(worldDb, wowDb, dbcSource, options, silentLogger);
    expect(second.stats.creatures).toBe(LIMIT);
    expect(second.runId).toBeGreaterThan(first.runId);
    const [itemSearchAfter] = await wowDb.query<{ n: number }>(
      "SELECT COUNT(*) AS n FROM wowdb_search_index WHERE entity_type = 'item'",
    );
    expect(Number(itemSearchAfter?.n)).toBe(Number(itemSearchBefore?.n));
  });
});
