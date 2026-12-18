import { Redis } from 'ioredis';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ALL_TABLES } from '@acore-wowdb/db';

import { env } from '../src/config/env.js';
import { InMemoryDbcSource } from '../src/extractors/dbc/dbc-source.js';
import { extractZoneCreatureLevels } from '../src/extractors/zone.extractor.js';
import { createWorldDb, type WorldDbClient } from '../src/extractors/world-db.js';
import { migrateWowDb } from '../src/loaders/migrate.js';
import { createWowDb, type WowDbClient } from '../src/loaders/target-db.js';
import { VERSION_KEY_SUFFIX } from '../src/loaders/version-key.js';
import { computeZoneLevelRanges } from '../src/parsers/zone-levels.js';
import { runObjectsSync } from '../src/pipelines/objects.pipeline.js';
import { runVendorsSync } from '../src/pipelines/vendors.pipeline.js';
import { runZonesSync } from '../src/pipelines/zones.pipeline.js';
import { encodeWdbc } from './helpers/wdbc-builder.js';
import {
  areaRow,
  dungeonMapRow,
  itemExtendedCostRow,
  lockRow,
  lockTypeRow,
  mapRow,
  WHOLE_CONTINENT,
  wmaRow,
} from './helpers/wdbc-fixtures.js';

const silentLogger = pino({ level: 'silent' });
const OBJECT_LIMIT = 3000;

/** pg 对 jsonb 列返回已解析对象；兼容字符串形式统一成对象再断言 */
function asJson(value: unknown): unknown {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

/**
 * 迷你世界 DBC：两张大陆（map 0 / 1，各一张覆盖全图的贴图行 → 区域 12 / 14）、
 * 一个两层团队副本（map 533 → 区域 3456，带入口）、一张零贴图地图（map 571 → 达拉然 4395）。
 * NPC 管道用例与物体管道共用同一套区域 ID，刷新点投影结果才能跨管道对账。
 */
function makeWorldDbcFiles(): Record<string, Buffer> {
  return {
    AreaTable: encodeWdbc([
      areaRow(12, 0, 0, '艾尔文森林', { areaLevel: 10, factionGroupMask: 2, zoneMusic: 7 }),
      areaRow(429, 0, 12, '水晶湖', { areaBit: -1 }),
      areaRow(14, 1, 0, '杜隆塔尔'),
      areaRow(3456, 533, 0, '纳克萨玛斯'),
      areaRow(4395, 571, 0, '达拉然'),
    ]),
    Map: encodeWdbc([
      mapRow(0, '东部王国', { directory: 'Azeroth' }),
      mapRow(1, '卡利姆多', { directory: 'Kalimdor' }),
      mapRow(533, '纳克萨玛斯', {
        directory: 'StratholmeRaid',
        instanceType: 2,
        areaTableId: 3456,
        entranceMap: 0,
        entranceX: 2280.5,
        entranceY: 5300.25,
        expansion: 2,
        maxPlayers: 40,
      }),
      mapRow(571, '诺森德', { directory: 'Northrend', expansion: 2 }),
    ]),
    WorldMapArea: encodeWdbc([
      wmaRow(30, 0, 12, 'Elwynn Forest', WHOLE_CONTINENT),
      wmaRow(141, 1, 14, 'Durotar', WHOLE_CONTINENT),
      // 零界行：有英文名但无贴图
      wmaRow(504, 571, 4395, 'Dalaran'),
    ]),
    DungeonMap: encodeWdbc([
      dungeonMapRow(56, 533, 1, { yMin: -3734.1, yMax: -2640.3, xMin: 2886.6, xMax: 3615.8 }),
      dungeonMapRow(60, 533, 5, { yMin: -4400.1, yMax: -2330.3, xMin: 2311.3, xMax: 3691.2 }),
      // 零界行不计楼层
      dungeonMapRow(99, 533, 7),
    ]),
  };
}

interface LiveCounts {
  search_item: number;
  search_npc: number;
  search_zone: number;
  search_object: number;
  spawn_creature: number;
  spawn_gameobject: number;
  loot_creature: number;
  loot_disenchant: number;
  loot_gameobject: number;
  source_drop_creature: number;
  source_gameobject: number;
  source_vendor: number;
}

/** 共享表各归属的线上行数快照，用于核对 carry-over */
async function readLiveCounts(wowDb: WowDbClient): Promise<LiveCounts> {
  const [row] = await wowDb.query<LiveCounts>(
    `SELECT
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'item') AS search_item,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'npc') AS search_npc,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'zone') AS search_zone,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'object') AS search_object,
       (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'creature') AS spawn_creature,
       (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'gameobject') AS spawn_gameobject,
       (SELECT COUNT(*) FROM wowdb_loot_index WHERE loot_type = 'creature') AS loot_creature,
       (SELECT COUNT(*) FROM wowdb_loot_index WHERE loot_type = 'disenchant') AS loot_disenchant,
       (SELECT COUNT(*) FROM wowdb_loot_index WHERE loot_type IN ('gameobject', 'item', 'fishing')) AS loot_gameobject,
       (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'drop' AND ref_type = 'creature') AS source_drop_creature,
       (SELECT COUNT(*) FROM wowdb_item_sources WHERE ref_type IN ('gameobject', 'item', 'zone')) AS source_gameobject,
       (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'vendor') AS source_vendor`,
  );
  return row as LiveCounts;
}

describe('zones / objects / vendors 管道真实库集成测试', () => {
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

  // 文件按字母序串行执行（fileParallelism: false）：本用例依赖 items / npcs 用例留下的限量物品、生物与刷新点，
  // 既作为共享表 carry-over 的真实来源，也作为区域等级区间与商人「线上实体」过滤的输入。
  it('当依次执行区域、物体、商人同步时应按 DBC 组装实体、保留他方共享行并原子切表', async () => {
    const migrateResult = await migrateWowDb(wowDb);
    expect(migrateResult.tableCount).toBe(ALL_TABLES.length);

    const before = await readLiveCounts(wowDb);
    expect(before.search_item).toBeGreaterThan(0);
    expect(before.search_npc).toBeGreaterThan(0);
    expect(before.spawn_creature).toBeGreaterThan(0);

    // ── 区域：全部来自四个世界 DBC；等级区间读线上刷新点 ⋈ 生物，用纯函数在同一库状态下复算期望 ──
    const expectedLevels = computeZoneLevelRanges(await extractZoneCreatureLevels(wowDb));
    const expected12 = expectedLevels.get(12);
    const expected14 = expectedLevels.get(14);

    const zones = await runZonesSync(
      worldDb,
      wowDb,
      new InMemoryDbcSource(makeWorldDbcFiles()),
      { targetEnv: 'staging', redisUrl: env.REDIS_URL, redisKeyPrefix: env.REDIS_KEY_PREFIX },
      silentLogger,
    );
    expect(zones.redisPublished).toBe(redis !== undefined);
    expect(zones.gate.passed).toBe(true);
    expect(zones.syncVersion).toMatch(/^\d{8}T\d{6}Z-[0-9a-f]{7}$/);

    const zoneRows = await wowDb.query<{
      id: number;
      parent_zone_id: number | null;
      name_zh: string;
      name_en: string;
      zone_type: string;
      map_id: number;
      continent_id: number | null;
      min_level: number;
      max_level: number;
      floor_count: number;
      expansion: number;
      disabled: boolean;
      detail_json: unknown;
    }>('SELECT * FROM wowdb_zones ORDER BY id ASC');
    expect(zoneRows.map((row) => Number(row.id))).toEqual([12, 14, 429, 3456, 4395]);

    const byId = new Map(zoneRows.map((row) => [Number(row.id), row]));
    const elwynn = byId.get(12);
    expect(elwynn).toMatchObject({
      parent_zone_id: null,
      name_zh: '艾尔文森林',
      name_en: 'Elwynn Forest',
      zone_type: 'outdoor',
      map_id: 0,
      continent_id: 0,
      expansion: 0,
    });
    expect(asJson(elwynn?.detail_json)).toMatchObject({
      areaLevel: 10,
      factionGroupMask: 2,
      zoneMusic: 7,
      hasMapTexture: true,
      disabled: null,
    });
    // 运营禁用按源库 disables(sourceType 2) 与封禁模块判定：室外夹具区域不在禁用地图上，disabled 为 false 而不是缺列
    expect(elwynn?.disabled).toBe(false);
    const disabledMapRows = await worldDb.query<{ entry: number; flags: number; comment: string }>(
      'SELECT entry, flags, comment FROM disables WHERE sourceType = 2 AND entry IN (0, 1, 533, 571)',
    );
    const keepOutRows = await worldDb.query<{ mapId: number | null; zoneID: number | null }>(
      'SELECT mapId, zoneID FROM mod_mko_map_lock WHERE mapId IN (0, 1, 533, 571)',
    );
    const isZoneDisabled = (zone: { id: number; map_id: number }): boolean =>
      disabledMapRows.some((row) => Number(row.entry) === Number(zone.map_id)) ||
      keepOutRows.some(
        (row) =>
          row.mapId !== null &&
          row.zoneID !== null &&
          Number(row.mapId) === Number(zone.map_id) &&
          Number(row.zoneID) === Number(zone.id),
      );
    for (const row of zoneRows) {
      expect(row.disabled).toBe(isZoneDisabled(row));
      expect((asJson(row.detail_json) as { disabled?: unknown }).disabled !== null).toBe(
        isZoneDisabled(row),
      );
    }
    expect(Number(elwynn?.min_level)).toBe(expected12?.minLevel ?? 0);
    expect(Number(elwynn?.max_level)).toBe(expected12?.maxLevel ?? 0);
    expect(Number(elwynn?.min_level)).toBeGreaterThan(0);

    const crystalLake = byId.get(429);
    expect(crystalLake?.parent_zone_id).toBe(12);
    expect(asJson(crystalLake?.detail_json)).toMatchObject({
      areaBit: -1,
      hasMapTexture: false,
    });

    const durotar = byId.get(14);
    expect(durotar).toMatchObject({ name_en: 'Durotar', continent_id: 1, zone_type: 'outdoor' });
    expect(Number(durotar?.min_level)).toBe(expected14?.minLevel ?? 0);
    expect(Number(durotar?.max_level)).toBe(expected14?.maxLevel ?? 0);

    // 团队副本：类型 / 资料片 / 人数上限来自 Map.dbc，楼层数来自 DungeonMap 非零界行，大陆为 null
    const naxx = byId.get(3456);
    expect(naxx).toMatchObject({
      zone_type: 'raid',
      continent_id: null,
      floor_count: 2,
      expansion: 2,
      parent_zone_id: null,
    });
    expect(asJson(naxx?.detail_json)).toMatchObject({
      mapNameZh: '纳克萨玛斯',
      mapDirectory: 'StratholmeRaid',
      entranceMap: 0,
      entranceX: 2280.5,
      entranceY: 5300.25,
      maxPlayers: 40,
      hasMapTexture: false,
    });
    // 本服 disables 表禁用了纳克萨玛斯：flags 位掩码 → 难度序号（从 1 起），备注原样透出
    const naxxDisable = disabledMapRows.find((row) => Number(row.entry) === 533);
    if (naxxDisable !== undefined) {
      const naxxFlags = Number(naxxDisable.flags);
      expect(asJson(naxx?.detail_json)).toMatchObject({
        disabled: {
          sources: ['disables'],
          modes: [1, 2, 3, 4].filter((mode) => (naxxFlags & (1 << (mode - 1))) !== 0),
          comment: naxxDisable.comment,
        },
      });
    }
    // 零界 WMA 行：有英文名但无贴图
    const dalaran = byId.get(4395);
    expect(dalaran).toMatchObject({
      name_en: 'Dalaran',
      continent_id: 571,
      floor_count: 1,
      expansion: 2,
    });
    expect(asJson(dalaran?.detail_json)).toMatchObject({ hasMapTexture: false });

    const afterZones = await readLiveCounts(wowDb);
    expect(afterZones.search_zone).toBe(5);
    expect(afterZones.search_item).toBe(before.search_item);
    expect(afterZones.search_npc).toBe(before.search_npc);

    // ── 物体：限量 3000 个模板；箱子 167 的 Data0 = 锁 43，迷你 Lock 给「钥匙 + 开锁 300 + 采矿 1」→ 取要求最低的采矿 ──
    const [maxObjectRow] = await worldDb.query<{ max_entry: number }>(
      'SELECT MAX(entry) AS max_entry FROM (SELECT entry FROM gameobject_template ORDER BY entry ASC LIMIT ?) t',
      [OBJECT_LIMIT],
    );
    const maxObjectId = Number(maxObjectRow?.max_entry ?? 0);
    const [expectedSpawnRow] = await worldDb.query<{ n: number }>(
      'SELECT COUNT(*) AS n FROM gameobject WHERE id <= ?',
      [maxObjectId],
    );
    const expectedObjectSpawns = Number(expectedSpawnRow?.n ?? 0);

    const objects = await runObjectsSync(
      worldDb,
      wowDb,
      new InMemoryDbcSource({
        ...makeWorldDbcFiles(),
        Lock: encodeWdbc([
          lockRow(43, [
            { type: 1, index: 0, skill: 0 },
            { type: 2, index: 1, skill: 300 },
            { type: 2, index: 3, skill: 1 },
          ]),
        ]),
        LockType: encodeWdbc([
          lockTypeRow(1, '开锁'),
          lockTypeRow(2, '草药学'),
          lockTypeRow(3, '采矿'),
          lockTypeRow(19, '钓鱼'),
        ]),
      }),
      {
        limit: OBJECT_LIMIT,
        targetEnv: 'staging',
        redisUrl: env.REDIS_URL,
        redisKeyPrefix: env.REDIS_KEY_PREFIX,
      },
      silentLogger,
    );
    expect(objects.gate.passed).toBe(true);

    const [objectCounts] = await wowDb.query<{
      objects: number;
      search_object: number;
      spawn_gameobject: number;
      projected: number;
      loot_gameobject: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_objects) AS objects,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'object') AS search_object,
         (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'gameobject') AS spawn_gameobject,
         (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'gameobject'
           AND ((map_id = 0 AND zone_id = 12) OR (map_id = 1 AND zone_id = 14))
           AND area_x BETWEEN 0 AND 100 AND area_y BETWEEN 0 AND 100) AS projected,
         (SELECT COUNT(*) FROM wowdb_loot_index WHERE loot_type = 'gameobject') AS loot_gameobject`,
    );
    expect(Number(objectCounts?.objects)).toBe(OBJECT_LIMIT);
    expect(Number(objectCounts?.search_object)).toBe(OBJECT_LIMIT);
    expect(Number(objectCounts?.spawn_gameobject)).toBe(expectedObjectSpawns);
    expect(Number(objectCounts?.projected)).toBeGreaterThan(0);
    expect(Number(objectCounts?.loot_gameobject)).toBeGreaterThan(0);

    const [chest] = await wowDb.query<{
      id: number;
      name_zh: string;
      name_en: string;
      object_type: number;
      req_skill_id: number;
      req_skill_value: number;
      zone_id: number | null;
      detail_json: unknown;
    }>('SELECT * FROM wowdb_objects WHERE id = 167');
    expect(chest).toMatchObject({
      name_en: "Abercrombie's Crate",
      object_type: 3,
      req_skill_id: 186,
      req_skill_value: 1,
    });
    expect(asJson(chest?.detail_json)).toMatchObject({
      lockId: 43,
      lootId: 167,
      reqSkillNameZh: '采矿',
    });

    const afterObjects = await readLiveCounts(wowDb);
    expect(afterObjects.spawn_creature).toBe(before.spawn_creature);
    expect(afterObjects.loot_creature).toBe(before.loot_creature);
    expect(afterObjects.loot_disenchant).toBe(before.loot_disenchant);
    expect(afterObjects.source_drop_creature).toBe(before.source_drop_creature);
    expect(afterObjects.search_item).toBe(before.search_item);
    expect(afterObjects.search_npc).toBe(before.search_npc);
    expect(afterObjects.search_zone).toBe(5);

    // ── 商人：只保留线上已有物品 / 生物的货架；扩展代价来自 ItemExtendedCost.dbc ──
    // 源库账号无权访问目标库表，oracle 两侧分别取数后在测试里求交：线上物品 ⋈ 线上生物 ⋈ 代价已入库（0 或 DBC 15）
    const liveCreatureIds = (
      await wowDb.query<{ id: number }>('SELECT id FROM wowdb_creatures')
    ).map((row) => Number(row.id));
    const liveItemIds = new Set(
      (await wowDb.query<{ id: number }>('SELECT id FROM wowdb_items')).map((row) =>
        Number(row.id),
      ),
    );
    const vendorSourceRows = await worldDb.query<{
      entry: number;
      item: number;
      ExtendedCost: number;
    }>('SELECT entry, item, ExtendedCost FROM npc_vendor WHERE item > 0 AND entry IN (?)', [
      liveCreatureIds,
    ]);
    const expectedVendorKeys = new Set(
      vendorSourceRows
        .filter(
          (row) =>
            liveItemIds.has(Number(row.item)) &&
            (Number(row.ExtendedCost) === 0 || Number(row.ExtendedCost) === 15),
        )
        .map((row) => `${row.entry}:${row.item}:${row.ExtendedCost}`),
    );
    const expectedVendors = expectedVendorKeys.size;

    const vendors = await runVendorsSync(
      worldDb,
      wowDb,
      new InMemoryDbcSource({
        ItemExtendedCost: encodeWdbc([
          itemExtendedCostRow(15, {
            honorPoints: 2000,
            reqArenaRating: 2200,
            reqItems: [{ itemId: 1, count: 1 }],
          }),
        ]),
      }),
      // 物品 / 生物来自前序用例的限量同步，货架行数不与源库全量比对，精确值由上方 oracle 断言
      {
        targetEnv: 'staging',
        redisUrl: env.REDIS_URL,
        redisKeyPrefix: env.REDIS_KEY_PREFIX,
        limited: true,
      },
      silentLogger,
    );
    expect(vendors.gate.passed).toBe(true);

    const [vendorCounts] = await wowDb.query<{
      vendors: number;
      sources: number;
      costs: number;
      honor: number;
      req_items: string;
      orphan: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_vendors) AS vendors,
         (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'vendor') AS sources,
         (SELECT COUNT(*) FROM wowdb_item_extended_costs) AS costs,
         (SELECT honor_points FROM wowdb_item_extended_costs WHERE id = 15) AS honor,
         (SELECT req_items_json FROM wowdb_item_extended_costs WHERE id = 15) AS req_items,
         (SELECT COUNT(*) FROM wowdb_vendors v
           WHERE v.creature_id NOT IN (SELECT id FROM wowdb_creatures)
              OR v.item_id NOT IN (SELECT id FROM wowdb_items)) AS orphan`,
    );
    expect(Number(vendorCounts?.vendors)).toBe(expectedVendors);
    expect(Number(vendorCounts?.vendors)).toBeGreaterThan(0);
    expect(Number(vendorCounts?.sources)).toBe(expectedVendors);
    expect(Number(vendorCounts?.costs)).toBe(1);
    expect(Number(vendorCounts?.honor)).toBe(2000);
    expect(asJson(vendorCounts?.req_items)).toEqual([{ itemId: 1, count: 1 }]);
    expect(Number(vendorCounts?.orphan)).toBe(0);

    const afterVendors = await readLiveCounts(wowDb);
    expect(afterVendors.source_vendor).toBe(expectedVendors);
    expect(afterVendors.source_gameobject).toBe(afterObjects.source_gameobject);
    expect(afterVendors.source_drop_creature).toBe(before.source_drop_creature);
    expect(afterVendors.search_object).toBe(OBJECT_LIMIT);

    // 三条管道各写一行 succeeded 同步记录，且无残留影子表
    const runs = await wowDb.query<{ status: string; dbc_fingerprint: string }>(
      'SELECT status, dbc_fingerprint FROM wowdb_sys_sync_runs WHERE id IN ($1, $2, $3) ORDER BY id ASC',
      [zones.runId, objects.runId, vendors.runId],
    );
    expect(runs.map((row) => row.status)).toEqual(['succeeded', 'succeeded', 'succeeded']);
    expect(runs[0]?.dbc_fingerprint).toMatch(
      /^AT:[0-9a-f]{10},MP:[0-9a-f]{10},WMA:[0-9a-f]{10},DM:[0-9a-f]{10}$/,
    );
    expect(runs[1]?.dbc_fingerprint).toMatch(/^LK:[0-9a-f]{10},LT:[0-9a-f]{10}$/);
    expect(runs[2]?.dbc_fingerprint).toMatch(/^IEC:[0-9a-f]{10}$/);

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
  });
});
