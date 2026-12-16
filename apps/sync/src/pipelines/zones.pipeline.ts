import type { SearchIndexTable, ZonesTable } from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildZoneRecords } from '../builders/zone.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractZoneCreatureLevels, extractZones } from '../extractors/zone.extractor.js';
import { runQualityGate, type QualityGateResult } from '../loaders/quality-gate.js';
import { carryOverCounts, insertCarryOver, readCarryOver } from '../loaders/carry-over.js';
import { ZONE_CARRY_OVER_OWNERS, ZONE_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { dropShadowTables, recreateShadowTables } from '../loaders/shadow-tables.js';
import { computeZoneLevelRanges } from '../parsers/zone-levels.js';
import {
  buildSyncVersion,
  finishSyncRun,
  insertSyncRun,
  type TargetEnv,
} from '../loaders/sync-runs.js';
import { switchShadowTables } from '../loaders/switch.js';
import type { WowDbClient } from '../loaders/target-db.js';
import { publishSyncVersion } from '../loaders/version-key.js';
import { QualityGateError } from './items.pipeline.js';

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
  'detail_json',
];

const SEARCH_INDEX_COLUMNS: readonly (keyof SearchIndexTable)[] = [
  'entity_type',
  'entity_id',
  'name_zh',
  'name_en',
  'sub_text_zh',
  'icon',
  'quality',
  'item_level',
  'req_level',
  'cu_flags',
  'popularity',
];

export interface ZonesSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
}

export interface ZonesSyncResult {
  readonly runId: number;
  readonly syncVersion: string;
  readonly gate: QualityGateResult;
  readonly durationMs: number;
  readonly redisPublished: boolean;
  readonly stats: Readonly<Record<string, unknown>>;
}

/**
 * 区域实体端到端同步：DBC 抽取 → 线上刷新点推导等级区间 → 构建 → 影子表写入 → 质量守卫 → 原子切表。
 * 区域全部来自 AreaTable / Map / WorldMapArea / DungeonMap 四个 DBC，不读源库 SQL 表；
 * 等级区间读的是线上 wowdb_spawns ⋈ wowdb_creatures，因此全量同步把 npcs 排在本管道之前。
 * 失败时删除影子表并标记 sync_run 为 failed，绝不切表。
 */
export async function runZonesSync(
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: ZonesSyncOptions,
  log: Logger,
): Promise<ZonesSyncResult> {
  const startedAt = Date.now();

  const extraction = await extractZones(dbcSource);
  log.info(
    {
      areas: extraction.tables.areas.length,
      maps: extraction.tables.maps.size,
      worldMapAreas: extraction.tables.projection.wmaByArea.size,
      floors: extraction.tables.floorCountByMap.size,
    },
    '区域抽取完成',
  );

  const syncVersion = buildSyncVersion(extraction.sourceAnchor, extraction.dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: extraction.sourceAnchor,
    dbcFingerprint: extraction.dbcFingerprint,
  });

  try {
    const levelRows = await extractZoneCreatureLevels(wowDb);
    const levelRanges = computeZoneLevelRanges(levelRows);
    const { records, searchIndex } = buildZoneRecords(extraction.tables, levelRanges);
    log.info(
      {
        zones: records.length,
        searchIndex: searchIndex.length,
        levelSamples: levelRows.length,
        levelRanges: levelRanges.size,
      },
      '区域构建完成',
    );

    // 共享检索表整表重建：物品 / NPC 等其余 entity_type 的检索行必须 carry-over
    const carryOver = await readCarryOver(wowDb, ZONE_CARRY_OVER_OWNERS);

    await recreateShadowTables(wowDb, ZONE_SCOPE_TABLES);
    const insertedZones = await wowDb.insertMany(shadowName('wowdb_zones'), ZONE_COLUMNS, records);
    const insertedSearch = await wowDb.insertMany(
      shadowName('wowdb_search_index'),
      SEARCH_INDEX_COLUMNS,
      searchIndex,
    );
    await insertCarryOver(wowDb, carryOver);
    const carryOverRows = Object.values(carryOver).reduce(
      (sum, result) => sum + result.rows.length,
      0,
    );
    log.info(
      { zones: insertedZones, searchIndex: insertedSearch, carryOver: carryOverRows },
      '影子表写入完成',
    );

    const gate = await runQualityGate(wowDb, {
      expectedItems: null,
      expectedCreatures: null,
      expectedZones: extraction.totalSourceCount,
      tables: ZONE_SCOPE_TABLES,
      carryOverCounts: carryOverCounts(carryOver),
    });
    for (const warning of gate.warnings) log.warn(warning);
    if (!gate.passed) throw new QualityGateError(gate.errors);

    await switchShadowTables(wowDb, ZONE_SCOPE_TABLES);
    log.info({ tables: ZONE_SCOPE_TABLES }, '原子切表完成');

    const redisPublished = await publishSyncVersion(
      options.redisUrl,
      options.redisKeyPrefix,
      syncVersion,
    );

    const durationMs = Date.now() - startedAt;
    const stats = { ...gate.metrics, warnings: gate.warnings, redisPublished };
    await finishSyncRun(wowDb, runId, { status: 'succeeded', statsJson: stats, durationMs });
    log.info({ syncVersion, runId, durationMs, redisPublished }, '区域同步成功');

    return { runId, syncVersion, gate, durationMs, redisPublished, stats };
  } catch (error) {
    await dropShadowTables(wowDb, ZONE_SCOPE_TABLES).catch((cleanupError: unknown) => {
      log.error({ err: cleanupError }, '清理影子表失败');
    });
    const durationMs = Date.now() - startedAt;
    await finishSyncRun(wowDb, runId, {
      status: 'failed',
      statsJson: { error: error instanceof Error ? error.message : String(error) },
      durationMs,
    }).catch((updateError: unknown) => {
      log.error({ err: updateError }, '更新 sync_run 状态失败');
    });
    throw error;
  }
}
