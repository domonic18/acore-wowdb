import type { CreaturesTable, SearchIndexTable, SpawnsTable } from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildBaseCreatureIdMap, buildCreatureRecords } from '../builders/creature.builder.js';
import { buildNpcSearchIndexRecords } from '../builders/search-index.builder.js';
import { buildSpawnRecords } from '../builders/spawn.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractCreatures } from '../extractors/creature.extractor.js';
import { extractSpawns } from '../extractors/spawn.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { extractZoneProjector } from '../extractors/zone.extractor.js';
import { runQualityGate, type QualityGateResult } from '../loaders/quality-gate.js';
import { carryOverCounts, insertCarryOver, readCarryOver } from '../loaders/carry-over.js';
import { NPC_CARRY_OVER_OWNERS, NPC_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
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

const CREATURE_COLUMNS: readonly (keyof CreaturesTable)[] = [
  'id',
  'name_zh',
  'name_en',
  'sub_name_zh',
  'sub_name_en',
  'icon',
  'display_id',
  'min_level',
  'max_level',
  'rank_type',
  'creature_type',
  'family_id',
  'faction_id',
  'side',
  'npc_flags',
  'zone_id',
  'base_creature_id',
  'difficulty_ids_json',
  'is_boss',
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

export interface NpcsSyncOptions {
  /** 抽样条数（按 entry 升序取前 N 条），仅用于本地验证；省略为全量 */
  readonly limit?: number;
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
}

export interface NpcsSyncResult {
  readonly runId: number;
  readonly syncVersion: string;
  readonly gate: QualityGateResult;
  readonly durationMs: number;
  readonly redisPublished: boolean;
  readonly stats: Readonly<Record<string, unknown>>;
}

/**
 * NPC 实体端到端同步：抽取 → 构建 → 影子表写入 → 质量守卫 → 原子切表 → 记录 sync_run → 刷新 Redis 版本。
 * 掉落不重建：/npcs/:id/drops 直接读物品管道产出的 wowdb_loot_index。
 * 失败时删除影子表并标记 sync_run 为 failed，绝不切表。
 */
export async function runNpcsSync(
  worldDb: WorldDbClient,
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: NpcsSyncOptions,
  log: Logger,
): Promise<NpcsSyncResult> {
  const startedAt = Date.now();
  const limited = options.limit !== undefined;

  const extraction = await extractCreatures(worldDb, dbcSource, { limit: options.limit });
  log.info(
    {
      creatures: extraction.creatures.length,
      locales: extraction.locales.size,
      models: extraction.displayIdByCreatureId.size,
      limit: options.limit,
    },
    'NPC 抽取完成',
  );

  const syncVersion = buildSyncVersion(extraction.sourceAnchor, extraction.dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: extraction.sourceAnchor,
    dbcFingerprint: extraction.dbcFingerprint,
  });

  try {
    const maxFetchedId =
      extraction.creatures.length > 0
        ? (extraction.creatures[extraction.creatures.length - 1]?.entry ?? 0)
        : 0;
    const spawnExtraction = await extractSpawns(worldDb, {
      maxCreatureId: limited ? maxFetchedId : undefined,
    });

    const projector = await extractZoneProjector(dbcSource);
    const validCreatureIds = new Set(extraction.creatures.map((row) => row.entry));
    const spawns = buildSpawnRecords(spawnExtraction.rows, validCreatureIds, {
      entityType: 'creature',
      projector,
    });
    const creatures = buildCreatureRecords(extraction.creatures, {
      locales: extraction.locales,
      displayIdByCreatureId: extraction.displayIdByCreatureId,
      dbc: extraction.dbc,
      zoneIdByEntityId: spawns.zoneIdByEntityId,
      baseCreatureIdByEntry: buildBaseCreatureIdMap(extraction.creatures),
      entityIdsWithSpawn: spawns.entityIdsWithSpawn,
    });
    const searchIndex = buildNpcSearchIndexRecords(creatures, spawns.entityIdsWithSpawn);
    log.info(
      {
        spawnRows: spawnExtraction.rows.length,
        spawns: spawns.records.length,
        searchIndex: searchIndex.length,
      },
      'NPC 构建完成',
    );

    // 共享表整表重建：物品等其余 entity_type 的检索行与 gameobject 刷新点必须 carry-over
    const carryOver = await readCarryOver(wowDb, NPC_CARRY_OVER_OWNERS);

    await recreateShadowTables(wowDb, NPC_SCOPE_TABLES);
    const insertedCreatures = await wowDb.insertMany(
      shadowName('wowdb_creatures'),
      CREATURE_COLUMNS,
      creatures,
    );
    const insertedSpawns = await wowDb.insertMany(
      shadowName('wowdb_spawns'),
      SPAWN_COLUMNS,
      spawns.records,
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
        creatures: insertedCreatures,
        spawns: insertedSpawns,
        searchIndex: insertedSearch,
        carryOver: carryOverRows,
      },
      '影子表写入完成',
    );

    const gate = await runQualityGate(wowDb, {
      expectedItems: null,
      expectedCreatures: limited ? null : extraction.totalSourceCount,
      tables: NPC_SCOPE_TABLES,
      carryOverCounts: carryOverCounts(carryOver),
    });
    for (const warning of gate.warnings) log.warn(warning);
    if (!gate.passed) throw new QualityGateError(gate.errors);

    await switchShadowTables(wowDb, NPC_SCOPE_TABLES);
    log.info({ tables: NPC_SCOPE_TABLES }, '原子切表完成');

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
    log.info({ syncVersion, runId, durationMs, redisPublished }, 'NPC 同步成功');

    return { runId, syncVersion, gate, durationMs, redisPublished, stats };
  } catch (error) {
    await dropShadowTables(wowDb, NPC_SCOPE_TABLES).catch((cleanupError: unknown) => {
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
