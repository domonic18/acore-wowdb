import { Redis } from 'ioredis';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ALL_TABLES } from '@acore-wowdb/db';

import { env } from '../src/config/env.js';
import { DUNGEON_MAP_LAYOUT } from '../src/extractors/dbc/layouts.js';
import { InMemoryDbcSource } from '../src/extractors/dbc/dbc-source.js';
import { createWorldDb, type WorldDbClient } from '../src/extractors/world-db.js';
import { migrateWowDb } from '../src/loaders/migrate.js';
import { createWowDb, type WowDbClient } from '../src/loaders/target-db.js';
import { VERSION_KEY_SUFFIX } from '../src/loaders/version-key.js';
import { runItemsSync } from '../src/pipelines/items.pipeline.js';
import { runNpcsSync } from '../src/pipelines/npcs.pipeline.js';
import { encodeWdbc, type WdbcCellInput } from './helpers/wdbc-builder.js';
import {
  areaRow,
  factionRow,
  locstring,
  mapRow,
  WHOLE_CONTINENT,
  wmaRow,
} from './helpers/wdbc-fixtures.js';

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

describe('npcs.pipeline 真实库集成测试', () => {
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

  it('当先物品后 NPC 各执行限量同步时应保留另一实体检索行、解析 DBC 名称与图标并原子切表', async () => {
    const migrateResult = await migrateWowDb(wowDb);
    expect(migrateResult.tableCount).toBe(ALL_TABLES.length);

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
    const [factionRowResult] = await worldDb.query<{ faction: number; n: number }>(
      'SELECT faction, COUNT(*) AS n FROM creature_template WHERE entry <= ? AND faction > 0 GROUP BY faction ORDER BY n DESC, faction ASC LIMIT 1',
      [maxEntry],
    );
    const commonFactionId = Number(factionRowResult?.faction ?? 0);
    const commonFactionCount = Number(factionRowResult?.n ?? 0);
    expect(commonFactionId).toBeGreaterThan(0);
    // 阵营期望值：合成模板 + 恰好使用部落玩家模板 2 的生物（联盟敌对 / 部落友善，同样判为部落）
    const [hordeSideRow] = await worldDb.query<{ n: number }>(
      'SELECT COUNT(*) AS n FROM creature_template WHERE entry <= ? AND faction IN (?, 2)',
      [maxEntry, commonFactionId],
    );
    const hordeSideCount = Number(hordeSideRow?.n ?? 0);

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
      // FactionTemplate 14 列：ID / Faction / Flags / OurMask / FriendlyMask / HostileMask / Enemy×4 / Friend×4
      // 模板 1 / 2 为真实玩家模板；限量范围内最常见的模板构造成「仅敌对联盟」（OurMask 取 0，
      // 否则玩家模板真实 HostileMask 中的 MONSTER 位会命中使其对双方敌对）→ side = 部落
      FactionTemplate: encodeWdbc([
        [1, 1, 72, 0b011, 0b010, 0b1100, 0, 0, 0, 0, 0, 0, 0, 0],
        [2, 2, 72, 0b101, 0b100, 0b1010, 0, 0, 0, 0, 0, 0, 0, 0],
        [commonFactionId, 999, 0, 0, 0, 0b010, 0, 0, 0, 0, 0, 0, 0, 0],
      ]),
      Faction: encodeWdbc([factionRow(999, '测试阵营')]),
      // 刷新点投影：两张大陆地图各给一个覆盖全图的 WMA 行，map 0 → 区域 12、map 1 → 区域 14
      AreaTable: encodeWdbc([areaRow(12, 0, 0, '艾尔文森林'), areaRow(14, 1, 0, '杜隆塔尔')]),
      Map: encodeWdbc([mapRow(0, '东部王国'), mapRow(1, '卡利姆多')]),
      WorldMapArea: encodeWdbc([
        wmaRow(30, 0, 12, 'Elwynn Forest', WHOLE_CONTINENT),
        wmaRow(141, 1, 14, 'Durotar', WHOLE_CONTINENT),
      ]),
      DungeonMap: encodeWdbc([[99, 999, 1, 0, 0, 0, 0, 0]], DUNGEON_MAP_LAYOUT.fieldCount),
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
    expect(first.stats.spawn_orphans_creature).toBe(0);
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
         (SELECT COUNT(*) FROM wowdb_creatures WHERE detail_json->>'typeNameZh' = '测试类型') AS type_n,
         (SELECT COUNT(*) FROM wowdb_creatures WHERE detail_json->>'familyNameZh' = '测试家族') AS family_n,
         (SELECT COUNT(*) FROM wowdb_creatures WHERE icon = 'test_icon') AS family_icon_n`,
    );
    expect(Number(named?.type_n)).toBeGreaterThan(0);
    expect(Number(named?.family_n)).toBeGreaterThan(0);
    expect(Number(named?.family_icon_n)).toBeGreaterThan(0);

    // 阵营：迷你模板仅敌对联盟 → side 判为部落（2），反应与 Faction.dbc 阵营名写入 detail_json
    const [factioned] = await wowDb.query<{ side_n: number; hostile_n: number; name_n: number }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_creatures WHERE side = 2) AS side_n,
         (SELECT COUNT(*) FROM wowdb_creatures
           WHERE detail_json->'reaction'->>'alliance' = 'hostile') AS hostile_n,
         (SELECT COUNT(*) FROM wowdb_creatures
           WHERE detail_json->>'factionNameZh' = '测试阵营') AS name_n`,
    );
    expect(Number(factioned?.side_n)).toBe(hordeSideCount);
    expect(Number(factioned?.hostile_n)).toBe(hordeSideCount);
    expect(Number(factioned?.name_n)).toBe(commonFactionCount);

    // 刷新点投影：大陆地图上的刷新点全部命中 WMA 行 → zone_id / 贴图坐标落库，生物宽表 zone_id 回填
    const [projected] = await wowDb.query<{
      continent: number;
      on_zone: number;
      with_xy: number;
      creature_zone: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'creature' AND map_id IN (0, 1)) AS continent,
         (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'creature' AND ((map_id = 0 AND zone_id = 12) OR (map_id = 1 AND zone_id = 14))) AS on_zone,
         (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'creature' AND zone_id IN (12, 14)
           AND area_x BETWEEN 0 AND 100 AND area_y BETWEEN 0 AND 100) AS with_xy,
         (SELECT COUNT(*) FROM wowdb_creatures WHERE zone_id IN (12, 14)) AS creature_zone`,
    );
    expect(Number(projected?.continent)).toBeGreaterThan(0);
    expect(Number(projected?.on_zone)).toBe(Number(projected?.continent));
    expect(Number(projected?.with_xy)).toBe(Number(projected?.continent));
    expect(Number(projected?.creature_zone)).toBeGreaterThan(0);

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
