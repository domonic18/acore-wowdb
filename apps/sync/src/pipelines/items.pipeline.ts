import type {
  ItemSourcesTable,
  ItemsTable,
  LootIndexTable,
  SearchIndexTable,
} from '@acore-wowdb/db';
import { getSourceTypeMask } from '@acore-wowdb/shared';
import type { Logger } from 'pino';

import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractItems } from '../extractors/item.extractor.js';
import { extractCreatureLoot } from '../extractors/loot.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { buildCreatureItemSources, buildDisenchantLoot } from '../builders/item-source.builder.js';
import { buildItemRecords } from '../builders/item.builder.js';
import { buildItemSearchIndexRecords } from '../builders/search-index.builder.js';
import {
  carryOverCounts,
  filterCarryOver,
  insertCarryOver,
  readCarryOver,
  type CarryOverBundle,
} from '../loaders/carry-over.js';
import { migrateWowDb, type MigrateOptions } from '../loaders/migrate.js';
import { runQualityGate, type QualityGateResult } from '../loaders/quality-gate.js';
import { ITEM_CARRY_OVER_OWNERS, ITEM_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { recreateShadowTables, dropShadowTables } from '../loaders/shadow-tables.js';
import {
  buildSyncVersion,
  finishSyncRun,
  insertSyncRun,
  type TargetEnv,
} from '../loaders/sync-runs.js';
import { switchShadowTables } from '../loaders/switch.js';
import type { WowDbClient } from '../loaders/target-db.js';
import { publishSyncVersion } from '../loaders/version-key.js';

const ITEM_COLUMNS: readonly (keyof ItemsTable)[] = [
  'id',
  'name_zh',
  'name_en',
  'description_zh',
  'description_en',
  'icon',
  'display_id',
  'quality',
  'item_class',
  'item_subclass',
  'inventory_type',
  'item_level',
  'required_level',
  'bonding',
  'allowable_class_mask',
  'allowable_race_mask',
  'item_set_id',
  'source_mask',
  'armor',
  'dps',
  'delay',
  'stat_str',
  'stat_agi',
  'stat_sta',
  'stat_int',
  'stat_spi',
  'stat_sp',
  'stat_ap',
  'stat_crit',
  'stat_haste',
  'stat_hit',
  'stat_arp',
  'stat_resil',
  'cu_flags',
  'detail_json',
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

export class QualityGateError extends Error {
  override readonly name = 'QualityGateError';
  constructor(readonly issues: readonly string[]) {
    super(`质量守卫未通过：\n- ${issues.join('\n- ')}`);
  }
}

/**
 * 只保留本轮物品的 carry-over 行：限量冒烟下物品表只有子集；全量下源库删物品后，物体 / 商人 / 任务 / 法术
 * 管道上一轮按旧物品集写入的行会悬空，而归属管道在读到新物品集前不会重建它们，不剔除守卫永远无法通过
 */
function limitCarryOverToItems(
  bundle: CarryOverBundle,
  validItemIds: ReadonlySet<number>,
): { bundle: CarryOverBundle; dropped: number } {
  let dropped = 0;
  const keep = (row: Readonly<Record<string, unknown>>): boolean => {
    const kept = validItemIds.has(Number(row.item_id));
    if (!kept) dropped++;
    return kept;
  };
  return {
    bundle: {
      ...bundle,
      wowdb_item_sources: filterCarryOver('wowdb_item_sources', bundle.wowdb_item_sources, keep),
      wowdb_loot_index: filterCarryOver('wowdb_loot_index', bundle.wowdb_loot_index, keep),
    },
    dropped,
  };
}

function carryOverRowCounts(bundle: CarryOverBundle): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const [table, result] of Object.entries(bundle)) {
    if (result) counts[table] = result.rows.length;
  }
  return counts;
}

export interface ItemsSyncOptions {
  /** 抽样条数（按 entry 升序取前 N 条），仅用于本地验证；省略为全量 */
  readonly limit?: number;
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
}

export interface ItemsSyncResult {
  readonly runId: number;
  readonly syncVersion: string;
  readonly gate: QualityGateResult;
  readonly durationMs: number;
  readonly redisPublished: boolean;
  readonly stats: Readonly<Record<string, unknown>>;
}

/**
 * 物品实体端到端同步：抽取 → 构建 → 影子表写入 → 质量守卫 → 原子切表 → 记录 sync_run → 刷新 Redis 版本。
 * 失败时删除影子表并标记 sync_run 为 failed，绝不切表。
 */
export async function runItemsSync(
  worldDb: WorldDbClient,
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: ItemsSyncOptions,
  log: Logger,
): Promise<ItemsSyncResult> {
  const startedAt = Date.now();
  const limited = options.limit !== undefined;

  const extraction = await extractItems(worldDb, dbcSource, { limit: options.limit });
  log.info(
    { items: extraction.items.length, locales: extraction.locales.size, limit: options.limit },
    '物品抽取完成',
  );

  const syncVersion = buildSyncVersion(extraction.sourceAnchor, extraction.dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: extraction.sourceAnchor,
    dbcFingerprint: extraction.dbcFingerprint,
  });

  try {
    const loot = await extractCreatureLoot(worldDb);
    const validItemIds = new Set(extraction.items.map((row) => row.entry));
    const sources = buildCreatureItemSources(loot, validItemIds);
    const disenchant = buildDisenchantLoot(loot, validItemIds);
    // 共享表整表重建：商人 / 容器 / 钓鱼 / 采集等其余来源的行从线上表原样带入
    const { bundle: carryOver, dropped: danglingCarryOver } = limitCarryOverToItems(
      await readCarryOver(wowDb, ITEM_CARRY_OVER_OWNERS),
      validItemIds,
    );
    if (danglingCarryOver > 0) {
      log.warn(
        { dropped: danglingCarryOver },
        '共享表 carry-over 行引用了本轮不存在的物品，已剔除；归属管道下轮重建后对齐',
      );
    }
    // source_mask 按位叠加：同一材料既可能掉落也可能由分解获得；其余来源取自 carry-over 行
    const sourceMaskByItemId = new Map(sources.sourceMaskByItemId);
    for (const [itemId, mask] of disenchant.sourceMaskByItemId) {
      sourceMaskByItemId.set(itemId, (sourceMaskByItemId.get(itemId) ?? 0) | mask);
    }
    for (const row of carryOver.wowdb_item_sources?.rows ?? []) {
      const itemId = Number(row.item_id);
      const mask = getSourceTypeMask(String(row.source_type));
      if (mask !== 0) {
        sourceMaskByItemId.set(itemId, (sourceMaskByItemId.get(itemId) ?? 0) | mask);
      }
    }
    const lootIndexRows = [...sources.lootIndexRows, ...disenchant.lootIndexRows];
    log.info(
      {
        lootTemplates: loot.creatureLootByLootId.size,
        lootIndex: sources.lootIndexRows.length,
        disenchantLootIndex: disenchant.lootIndexRows.length,
        itemSources: sources.itemSourceRows.length,
      },
      '掉落展开完成',
    );

    const items = buildItemRecords(
      extraction.items,
      extraction.locales,
      extraction.iconsByDisplayId,
      sourceMaskByItemId,
    );
    const searchIndex = buildItemSearchIndexRecords(items);

    await recreateShadowTables(wowDb, ITEM_SCOPE_TABLES);
    const insertedItems = await wowDb.insertMany(shadowName('wowdb_items'), ITEM_COLUMNS, items);
    const insertedSources = await wowDb.insertMany(
      shadowName('wowdb_item_sources'),
      SOURCE_COLUMNS,
      sources.itemSourceRows,
    );
    const insertedLoot = await wowDb.insertMany(
      shadowName('wowdb_loot_index'),
      LOOT_INDEX_COLUMNS,
      lootIndexRows,
    );
    const insertedSearch = await wowDb.insertMany(
      shadowName('wowdb_search_index'),
      SEARCH_INDEX_COLUMNS,
      searchIndex,
    );
    await insertCarryOver(wowDb, carryOver);
    log.info(
      {
        items: insertedItems,
        itemSources: insertedSources,
        lootIndex: insertedLoot,
        searchIndex: insertedSearch,
        carryOver: carryOverRowCounts(carryOver),
      },
      '影子表写入完成',
    );

    const gate = await runQualityGate(wowDb, {
      expectedItems: limited ? null : extraction.totalSourceCount,
      expectedCreatures: null,
      tables: ITEM_SCOPE_TABLES,
      carryOverCounts: carryOverCounts(carryOver),
    });
    for (const warning of gate.warnings) log.warn(warning);
    if (!gate.passed) throw new QualityGateError(gate.errors);

    await switchShadowTables(wowDb, ITEM_SCOPE_TABLES);
    log.info({ tables: ITEM_SCOPE_TABLES }, '原子切表完成');

    const redisPublished = await publishSyncVersion(
      options.redisUrl,
      options.redisKeyPrefix,
      syncVersion,
    );

    const durationMs = Date.now() - startedAt;
    const stats = {
      ...gate.metrics,
      limited,
      warnings: gate.warnings,
      redisPublished,
    };
    await finishSyncRun(wowDb, runId, { status: 'succeeded', statsJson: stats, durationMs });
    log.info({ syncVersion, runId, durationMs, redisPublished }, '同步成功');

    return { runId, syncVersion, gate, durationMs, redisPublished, stats };
  } catch (error) {
    await dropShadowTables(wowDb, ITEM_SCOPE_TABLES).catch((cleanupError: unknown) => {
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

export async function runMigrate(
  wowDb: WowDbClient,
  log: Logger,
  options: Pick<MigrateOptions, 'runtimeRole'>,
): Promise<void> {
  const result = await migrateWowDb(wowDb, options);
  if (result.ftIndexMode === 'none') {
    log.warn(
      { skippedFtIndexes: result.skippedFtIndexes, note: result.ftIndexNote },
      '全文检索索引未建立：中文包含检索退化为顺序扫描，装好 pg_trgm / pg_bigm 后重跑 migrate 即可补建',
    );
  }
  log.info(
    {
      files: result.files,
      applied: result.appliedStatements,
      skippedExisting: result.skippedExisting,
      tables: result.tableCount,
      runtimeGrants: result.runtimeGrants,
      ftIndexMode: result.ftIndexMode,
    },
    '迁移完成',
  );
}
