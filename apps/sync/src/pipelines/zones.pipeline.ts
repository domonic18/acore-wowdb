import type { ZonesTable } from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildZoneRecords } from '../builders/zone.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractDisables } from '../extractors/disable.extractor.js';
import { extractZoneCreatureLevels, extractZones } from '../extractors/zone.extractor.js';
import { SEARCH_INDEX_COLUMNS } from '../loaders/columns.js';
import { runEntitySync, type EntitySyncResult } from '../loaders/run-entity-sync.js';
import { ZONE_CARRY_OVER_OWNERS, ZONE_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { computeZoneLevelRanges } from '../parsers/zone-levels.js';
import { buildSyncVersion, insertSyncRun, type TargetEnv } from '../loaders/sync-runs.js';
import type { WowDbClient } from '../loaders/target-db.js';
import type { WorldDbClient } from '../extractors/world-db.js';

const ZONE_COLUMNS: readonly (keyof ZonesTable)[] = [
  'id',
  'map_id',
  'parent_zone_id',
  'name_zh',
  'name_en',
  'zone_type',
  'continent_id',
  'min_level',
  'max_level',
  'floor_count',
  'expansion',
  'disabled',
  'detail_json',
];

export interface ZonesSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
}

export type ZonesSyncResult = EntitySyncResult;

/**
 * 区域实体端到端同步：DBC 抽取 + 源库运营禁用表 → 线上刷新点推导等级区间 → 构建 → 影子表写入 → 质量守卫 → 原子切表。
 * 区域全部来自 AreaTable / Map / WorldMapArea / DungeonMap 四个 DBC；只有禁用口径读源库 SQL 表
 * （核心 disables + mod-keep-out 封禁），锚点计入其行数，禁用变更会推进 sync_version 刷新缓存。
 * 等级区间读的是线上 wowdb_spawns ⋈ wowdb_creatures，因此全量同步把 npcs 排在本管道之前。
 * 失败时删除影子表并标记 sync_run 为 failed，绝不切表。
 */
export async function runZonesSync(
  worldDb: WorldDbClient,
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: ZonesSyncOptions,
  log: Logger,
): Promise<ZonesSyncResult> {
  const startedAt = Date.now();

  const [extraction, disables] = await Promise.all([
    extractZones(dbcSource),
    extractDisables(worldDb),
  ]);
  for (const table of disables.missingTables) {
    log.warn({ table }, '源库缺少禁用表，相关区域 / 任务按未禁用处理');
  }
  log.info(
    {
      areas: extraction.tables.areas.length,
      maps: extraction.tables.maps.size,
      worldMapAreas: extraction.tables.projection.wmaByArea.size,
      floors: extraction.tables.floorCountByMap.size,
      disabledMaps: disables.disabledMaps.size,
      keepOutZones: disables.keepOutZones.length,
    },
    '区域抽取完成',
  );

  const syncVersion = buildSyncVersion(
    `${extraction.sourceAnchor},disables:maps=${disables.disabledMaps.size},keepout=${disables.keepOutZones.length}`,
    extraction.dbcFingerprint,
  );
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: extraction.sourceAnchor,
    dbcFingerprint: extraction.dbcFingerprint,
  });

  return runEntitySync({
    wowDb,
    log,
    scopeTables: ZONE_SCOPE_TABLES,
    owners: ZONE_CARRY_OVER_OWNERS,
    syncVersion,
    runId,
    startedAt,
    redisUrl: options.redisUrl,
    redisKeyPrefix: options.redisKeyPrefix,
    successMessage: '区域同步成功',
    write: async () => {
      const levelRows = await extractZoneCreatureLevels(wowDb);
      const levelRanges = computeZoneLevelRanges(levelRows);
      const { records, searchIndex } = buildZoneRecords(extraction.tables, levelRanges, disables);
      const disabledZones = records.filter((record) => record.disabled).length;
      log.info(
        {
          zones: records.length,
          searchIndex: searchIndex.length,
          levelSamples: levelRows.length,
          levelRanges: levelRanges.size,
          disabledZones,
        },
        '区域构建完成',
      );

      const insertedZones = await wowDb.insertMany(
        shadowName('wowdb_zones'),
        ZONE_COLUMNS,
        records,
      );
      const insertedSearch = await wowDb.insertMany(
        shadowName('wowdb_search_index'),
        SEARCH_INDEX_COLUMNS,
        searchIndex,
      );

      return {
        gate: {
          expectedItems: null,
          expectedCreatures: null,
          expectedZones: extraction.totalSourceCount,
        },
        writeLog: { zones: insertedZones, searchIndex: insertedSearch },
      };
    },
  });
}
