import type { ObjectsTable } from '@acore-wowdb/db';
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
import {
  ITEM_SOURCE_COLUMNS,
  LOOT_INDEX_COLUMNS,
  SEARCH_INDEX_COLUMNS,
  SPAWN_COLUMNS,
} from '../loaders/columns.js';
import { runEntitySync, type EntitySyncResult } from '../loaders/run-entity-sync.js';
import { OBJECT_CARRY_OVER_OWNERS, OBJECT_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { buildSyncVersion, insertSyncRun, type TargetEnv } from '../loaders/sync-runs.js';
import type { WowDbClient } from '../loaders/target-db.js';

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

export interface ObjectsSyncOptions {
  /** 抽样条数（按 entry 升序取前 N 条），仅用于本地验证；省略为全量 */
  readonly limit?: number;
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
}

export type ObjectsSyncResult = EntitySyncResult;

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

  const maxFetchedId =
    extraction.templates.length > 0
      ? (extraction.templates[extraction.templates.length - 1]?.entry ?? 0)
      : 0;

  return runEntitySync({
    wowDb,
    log,
    scopeTables: OBJECT_SCOPE_TABLES,
    owners: OBJECT_CARRY_OVER_OWNERS,
    syncVersion,
    runId,
    startedAt,
    redisUrl: options.redisUrl,
    redisKeyPrefix: options.redisKeyPrefix,
    successMessage: '物体同步成功',
    failedExtra: { limited },
    write: async () => {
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
        ITEM_SOURCE_COLUMNS,
        sources.itemSourceRows,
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
          expectedObjects: limited ? null : extraction.totalSourceCount,
        },
        stats: {
          limited,
          sourceSpawns: spawnExtraction.totalSourceCount,
        },
        writeLog: {
          objects: insertedObjects,
          spawns: insertedSpawns,
          lootIndex: insertedLoot,
          itemSources: insertedSources,
          searchIndex: insertedSearch,
        },
      };
    },
  });
}
