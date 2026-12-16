import type {
  ItemSourcesTable,
  LootIndexTable,
  ObjectsTable,
  SearchIndexTable,
  SpawnsTable,
} from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildObjectItemSources, buildObjectRecords } from '../builders/object.builder.js';
import { buildSpawnRecords } from '../builders/spawn.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractLiveItems, extractLiveZones } from '../extractors/live.extractor.js';
import { extractObjectLoot } from '../extractors/loot.extractor.js';
import { extractObjectLocks, extractObjectTemplates } from '../extractors/object.extractor.js';
import { extractObjectSpawns } from '../extractors/spawn.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { extractZoneProjector } from '../extractors/zone.extractor.js';
import { carryOverCounts, insertCarryOver, readCarryOver } from '../loaders/carry-over.js';
import { runQualityGate, type QualityGateResult } from '../loaders/quality-gate.js';
import { OBJECT_CARRY_OVER_OWNERS, OBJECT_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { dropShadowTables, recreateShadowTables } from '../loaders/shadow-tables.js';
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

const OBJECT_COLUMNS: readonly (keyof ObjectsTable)[] = [
  'id',
  'name_zh',
  'name_en',
  'object_type',
  'display_id',
  'req_skill_id',
  'req_skill_value',
  'zone_id',
  'cu_flags',
  'detail_json',
];

const SPAWN_COLUMNS: readonly (keyof Omit<SpawnsTable, 'id'>)[] = [
  'entity_type',
  'entity_id',
  'guid',
  'map_id',
  'zone_id',
  'floor',
  'area_x',
  'area_y',
  'world_x',
  'world_y',
  'world_z',
  'respawn_sec',
  'spawn_mask',
  'phase_mask',
];

const LOOT_INDEX_COLUMNS: readonly (keyof Omit<LootIndexTable, 'id'>)[] = [
  'loot_type',
  'source_id',
  'item_id',
  'drop_chance',
  'min_count',
  'max_count',
  'loot_mode',
  'difficulty_tag',
  'is_quest_required',
  'reference_chain',
  'condition_desc',
];

const SOURCE_COLUMNS: readonly (keyof Omit<ItemSourcesTable, 'id'>)[] = [
  'item_id',
  'source_type',
  'ref_type',
  'ref_id',
  'difficulty_tag',
  'zone_id',
  'drop_chance',
  'extra_json',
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

export interface ObjectsSyncOptions {
  /** 抽样条数（按 entry 升序取前 N 条），仅用于本地验证；省略为全量 */
  readonly limit?: number;
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
}

export interface ObjectsSyncResult {
  readonly runId: number;
  readonly syncVersion: string;
  readonly gate: QualityGateResult;
  readonly durationMs: number;
  readonly redisPublished: boolean;
  readonly stats: Readonly<Record<string, unknown>>;
}

/**
 * 物体实体端到端同步：抽取 → 投影刷新点 → 展开箱子 / 容器 / 钓鱼掉落 → 影子表写入 → 质量守卫 → 原子切表。
 * 掉落物品只保留线上 wowdb_items 已有者（守卫要求外键命中），因此全量同步把本管道排在 items 之前、
 * 由 items 管道最后把容器 / 采集 / 钓鱼来源叠加进 source_mask。失败时删除影子表并标记 sync_run 为 failed。
 */
export async function runObjectsSync(
  worldDb: WorldDbClient,
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: ObjectsSyncOptions,
  log: Logger,
): Promise<ObjectsSyncResult> {
  const startedAt = Date.now();
  const limited = options.limit !== undefined;

  const [extraction, locks] = await Promise.all([
    extractObjectTemplates(worldDb, { limit: options.limit }),
    extractObjectLocks(dbcSource),
  ]);
  log.info(
    {
      objects: extraction.templates.length,
      locales: extraction.locales.size,
      locks: locks.locks.size,
      limit: options.limit,
    },
    '物体抽取完成',
  );

  const syncVersion = buildSyncVersion(extraction.sourceAnchor, locks.dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: extraction.sourceAnchor,
    dbcFingerprint: locks.dbcFingerprint,
  });

  try {
    const maxFetchedId =
      extraction.templates.length > 0
        ? (extraction.templates[extraction.templates.length - 1]?.entry ?? 0)
        : 0;
    const [spawnExtraction, projector, objectLoot, liveItems, liveZones] = await Promise.all([
      extractObjectSpawns(worldDb, limited ? { maxObjectId: maxFetchedId } : {}),
      extractZoneProjector(dbcSource),
      extractObjectLoot(worldDb),
      extractLiveItems(wowDb),
      extractLiveZones(wowDb),
    ]);

    const validObjectIds = new Set(extraction.templates.map((row) => row.entry));
    const spawns = buildSpawnRecords(spawnExtraction.rows, validObjectIds, {
      entityType: 'gameobject',
      projector,
    });
    const { records, searchIndex, sourceTypeByEntry } = buildObjectRecords(extraction.templates, {
      locales: extraction.locales,
      locks: locks.locks,
      lockTypeNameZh: locks.lockTypeNameZh,
      zoneIdByEntityId: spawns.zoneIdByEntityId,
      entityIdsWithSpawn: spawns.entityIdsWithSpawn,
    });
    const sources = buildObjectItemSources(records, sourceTypeByEntry, {
      loot: objectLoot,
      liveItems,
      liveZones,
    });
    log.info(
      {
        spawnRows: spawnExtraction.rows.length,
        spawns: spawns.records.length,
        objects: records.length,
        searchIndex: searchIndex.length,
        lootIndex: sources.lootIndexRows.length,
        itemSources: sources.itemSourceRows.length,
      },
      '物体构建完成',
    );

    // 共享表整表重建：NPC 刷新点 / 物品与 NPC 检索行 / 生物掉落等其余归属必须 carry-over
    const carryOver = await readCarryOver(wowDb, OBJECT_CARRY_OVER_OWNERS);

    await recreateShadowTables(wowDb, OBJECT_SCOPE_TABLES);
    const insertedObjects = await wowDb.insertMany(
      shadowName('wowdb_objects'),
      OBJECT_COLUMNS,
      records,
    );
    const insertedSpawns = await wowDb.insertMany(
      shadowName('wowdb_spawns'),
      SPAWN_COLUMNS,
      spawns.records,
    );
    const insertedLoot = await wowDb.insertMany(
      shadowName('wowdb_loot_index'),
      LOOT_INDEX_COLUMNS,
      sources.lootIndexRows,
    );
    const insertedSources = await wowDb.insertMany(
      shadowName('wowdb_item_sources'),
      SOURCE_COLUMNS,
      sources.itemSourceRows,
    );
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
      {
        objects: insertedObjects,
        spawns: insertedSpawns,
        lootIndex: insertedLoot,
        itemSources: insertedSources,
        searchIndex: insertedSearch,
        carryOver: carryOverRows,
      },
      '影子表写入完成',
    );

    const gate = await runQualityGate(wowDb, {
      expectedItems: null,
      expectedCreatures: null,
      expectedObjects: limited ? null : extraction.totalSourceCount,
      tables: OBJECT_SCOPE_TABLES,
      carryOverCounts: carryOverCounts(carryOver),
    });
    for (const warning of gate.warnings) log.warn(warning);
    if (!gate.passed) throw new QualityGateError(gate.errors);

    await switchShadowTables(wowDb, OBJECT_SCOPE_TABLES);
    log.info({ tables: OBJECT_SCOPE_TABLES }, '原子切表完成');

    const redisPublished = await publishSyncVersion(
      options.redisUrl,
      options.redisKeyPrefix,
      syncVersion,
    );

    const durationMs = Date.now() - startedAt;
    const stats = {
      ...gate.metrics,
      limited,
      sourceSpawns: spawnExtraction.totalSourceCount,
      warnings: gate.warnings,
      redisPublished,
    };
    await finishSyncRun(wowDb, runId, { status: 'succeeded', statsJson: stats, durationMs });
    log.info({ syncVersion, runId, durationMs, redisPublished }, '物体同步成功');

    return { runId, syncVersion, gate, durationMs, redisPublished, stats };
  } catch (error) {
    await dropShadowTables(wowDb, OBJECT_SCOPE_TABLES).catch((cleanupError: unknown) => {
      log.error({ err: cleanupError }, '清理影子表失败');
    });
    const durationMs = Date.now() - startedAt;
    await finishSyncRun(wowDb, runId, {
      status: 'failed',
      statsJson: { error: error instanceof Error ? error.message : String(error), limited },
      durationMs,
    }).catch((updateError: unknown) => {
      log.error({ err: updateError }, '更新 sync_run 状态失败');
    });
    throw error;
  }
}
