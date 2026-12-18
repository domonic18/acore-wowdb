import type { CreaturesTable } from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildBaseCreatureIdMap, buildCreatureRecords } from '../builders/creature.builder.js';
import { buildNpcSearchIndexRecords } from '../builders/search-index.builder.js';
import { buildSpawnRecords } from '../builders/spawn.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractCreatures } from '../extractors/creature.extractor.js';
import { extractSpawns } from '../extractors/spawn.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { extractZoneProjector } from '../extractors/zone.extractor.js';
import { SEARCH_INDEX_COLUMNS, SPAWN_COLUMNS } from '../loaders/columns.js';
import { runEntitySync, type EntitySyncResult } from '../loaders/run-entity-sync.js';
import { NPC_CARRY_OVER_OWNERS, NPC_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { buildSyncVersion, insertSyncRun, type TargetEnv } from '../loaders/sync-runs.js';
import type { WowDbClient } from '../loaders/target-db.js';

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

export interface NpcsSyncOptions {
  /** 抽样条数（按 entry 升序取前 N 条），仅用于本地验证；省略为全量 */
  readonly limit?: number;
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
}

export type NpcsSyncResult = EntitySyncResult;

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

  const maxFetchedId =
    extraction.creatures.length > 0
      ? (extraction.creatures[extraction.creatures.length - 1]?.entry ?? 0)
      : 0;

  return runEntitySync({
    wowDb,
    log,
    scopeTables: NPC_SCOPE_TABLES,
    owners: NPC_CARRY_OVER_OWNERS,
    syncVersion,
    runId,
    startedAt,
    redisUrl: options.redisUrl,
    redisKeyPrefix: options.redisKeyPrefix,
    successMessage: 'NPC 同步成功',
    failedExtra: { limited },
    write: async () => {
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

      return {
        gate: {
          expectedItems: null,
          expectedCreatures: limited ? null : extraction.totalSourceCount,
        },
        stats: {
          limited,
          sourceSpawns: spawnExtraction.totalSourceCount,
        },
        writeLog: {
          creatures: insertedCreatures,
          spawns: insertedSpawns,
          searchIndex: insertedSearch,
        },
      };
    },
  });
}
