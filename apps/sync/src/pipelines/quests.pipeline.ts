import type {
  ItemSourcesTable,
  QuestRelationsTable,
  QuestsTable,
  SearchIndexTable,
} from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildQuestRecords } from '../builders/quest.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractDisables } from '../extractors/disable.extractor.js';
import { extractLiveEntityIds, extractLiveZones } from '../extractors/live.extractor.js';
import {
  extractQuestDbcTables,
  extractQuests,
  type QuestExtractionResult,
} from '../extractors/quest.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { runQualityGate, type QualityGateResult } from '../loaders/quality-gate.js';
import { carryOverCounts, insertCarryOver, readCarryOver } from '../loaders/carry-over.js';
import { QUEST_CARRY_OVER_OWNERS, QUEST_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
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

const QUEST_COLUMNS: readonly (keyof QuestsTable)[] = [
  'id',
  'title_zh',
  'title_en',
  'zone_or_sort',
  'zone_id',
  'quest_level',
  'min_level',
  'quest_type',
  'side',
  'quest_flags',
  'is_daily',
  'is_repeatable',
  'exclusive_group',
  'reward_xp',
  'reward_money',
  'cu_flags',
  'detail_json',
];

const QUEST_RELATION_COLUMNS: readonly (keyof Omit<QuestRelationsTable, 'id'>)[] = [
  'quest_id',
  'relation_type',
  'ref_id',
];

const ITEM_SOURCE_COLUMNS: readonly (keyof Omit<ItemSourcesTable, 'id'>)[] = [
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

export interface QuestsSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  /** 抽样条数（按 ID 升序取前 N 条），仅本地验证；带 limit 时守卫不与源库全量比对 */
  readonly limit?: number;
}

export interface QuestsSyncResult {
  readonly runId: number;
  readonly syncVersion: string;
  readonly gate: QualityGateResult;
  readonly durationMs: number;
  readonly redisPublished: boolean;
  readonly stats: Readonly<Record<string, unknown>>;
}

/**
 * 任务实体端到端同步：源库 SQL + 五个 DBC 抽取 → 线上区域 / 实体集合过滤 → 构建 → 影子表写入 → 质量守卫 → 原子切表。
 * 关系与物品来源只保留线上 wowdb_items / wowdb_creatures / wowdb_objects 已有者，根区域沿线上 wowdb_zones 上溯，
 * 因此全量同步把本管道排在 npcs / zones / objects 之后、items 之前（source_mask 由 items 最后叠加）。
 * 失败时删除影子表并标记 sync_run 为 failed，绝不切表。
 */
export async function runQuestsSync(
  worldDb: WorldDbClient,
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: QuestsSyncOptions,
  log: Logger,
): Promise<QuestsSyncResult> {
  const startedAt = Date.now();

  const [dbcTables, sqlTables, disables] = await Promise.all([
    extractQuestDbcTables(dbcSource),
    extractQuests(worldDb, { limit: options.limit }),
    extractDisables(worldDb),
  ]);
  for (const table of disables.missingTables) {
    log.warn({ table }, '源库缺少禁用表，任务按未禁用处理');
  }
  // 运营禁用行数计入锚点：disables 变更即使 quest_template 不变也推进 sync_version 刷新缓存
  const sourceAnchor = `${sqlTables.sourceAnchor},disables:quests=${disables.disabledQuestIds.size}`;
  const extraction: QuestExtractionResult = { ...sqlTables, ...dbcTables, sourceAnchor };
  log.info(
    {
      quests: extraction.templates.length,
      poi: extraction.poi.length,
      starters: extraction.npcStarters.length + extraction.objectStarters.length,
      enders: extraction.npcEnders.length + extraction.objectEnders.length,
      disabledQuests: disables.disabledQuestIds.size,
    },
    '任务抽取完成',
  );

  const syncVersion = buildSyncVersion(extraction.sourceAnchor, extraction.dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: extraction.sourceAnchor,
    dbcFingerprint: extraction.dbcFingerprint,
  });

  try {
    const [liveZones, liveItemIds, liveCreatureIds, liveObjectIds] = await Promise.all([
      extractLiveZones(wowDb),
      extractLiveEntityIds(wowDb, 'wowdb_items'),
      extractLiveEntityIds(wowDb, 'wowdb_creatures'),
      extractLiveEntityIds(wowDb, 'wowdb_objects'),
    ]);
    const built = buildQuestRecords(extraction, {
      liveZones,
      liveItemIds,
      liveCreatureIds,
      liveObjectIds,
      disabledQuestIds: disables.disabledQuestIds,
    });
    log.info(
      {
        quests: built.records.length,
        relations: built.relations.length,
        itemSources: built.itemSourceRows.length,
        searchIndex: built.searchIndex.length,
        skipped: built.skipped,
      },
      '任务构建完成',
    );

    // 共享检索 / 来源表整表重建：其余 entity_type 与来源归属的行必须 carry-over
    const carryOver = await readCarryOver(wowDb, QUEST_CARRY_OVER_OWNERS);

    await recreateShadowTables(wowDb, QUEST_SCOPE_TABLES);
    const insertedQuests = await wowDb.insertMany(
      shadowName('wowdb_quests'),
      QUEST_COLUMNS,
      built.records,
    );
    const insertedRelations = await wowDb.insertMany(
      shadowName('wowdb_quest_relations'),
      QUEST_RELATION_COLUMNS,
      built.relations,
    );
    const insertedSources = await wowDb.insertMany(
      shadowName('wowdb_item_sources'),
      ITEM_SOURCE_COLUMNS,
      built.itemSourceRows,
    );
    const insertedSearch = await wowDb.insertMany(
      shadowName('wowdb_search_index'),
      SEARCH_INDEX_COLUMNS,
      built.searchIndex,
    );
    await insertCarryOver(wowDb, carryOver);
    const carryOverRows = Object.values(carryOver).reduce(
      (sum, result) => sum + result.rows.length,
      0,
    );
    log.info(
      {
        quests: insertedQuests,
        relations: insertedRelations,
        itemSources: insertedSources,
        searchIndex: insertedSearch,
        carryOver: carryOverRows,
      },
      '影子表写入完成',
    );

    const gate = await runQualityGate(wowDb, {
      expectedItems: null,
      expectedCreatures: null,
      expectedQuests: options.limit !== undefined ? null : extraction.totalSourceCount,
      tables: QUEST_SCOPE_TABLES,
      carryOverCounts: carryOverCounts(carryOver),
    });
    for (const warning of gate.warnings) log.warn(warning);
    if (!gate.passed) throw new QualityGateError(gate.errors);

    await switchShadowTables(wowDb, QUEST_SCOPE_TABLES);
    log.info({ tables: QUEST_SCOPE_TABLES }, '原子切表完成');

    const redisPublished = await publishSyncVersion(
      options.redisUrl,
      options.redisKeyPrefix,
      syncVersion,
    );

    const durationMs = Date.now() - startedAt;
    const stats = {
      ...gate.metrics,
      skipped: built.skipped,
      warnings: gate.warnings,
      redisPublished,
    };
    await finishSyncRun(wowDb, runId, { status: 'succeeded', statsJson: stats, durationMs });
    log.info({ syncVersion, runId, durationMs, redisPublished }, '任务同步成功');

    return { runId, syncVersion, gate, durationMs, redisPublished, stats };
  } catch (error) {
    await dropShadowTables(wowDb, QUEST_SCOPE_TABLES).catch((cleanupError: unknown) => {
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
