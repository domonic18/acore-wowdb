import type { ItemsTable } from '@acore-wowdb/db';
import { getSourceTypeMask } from '@acore-wowdb/shared';
import type { Logger } from 'pino';

import { buildItemRecords } from '../builders/item.builder.js';
import { buildCreatureItemSources, buildDisenchantLoot } from '../builders/item-source.builder.js';
import { buildItemSearchIndexRecords } from '../builders/search-index.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractItems } from '../extractors/item.extractor.js';
import { extractCreatureLoot } from '../extractors/loot.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { filterCarryOver, type CarryOverBundle } from '../loaders/carry-over.js';
import {
  ITEM_SOURCE_COLUMNS,
  LOOT_INDEX_COLUMNS,
  SEARCH_INDEX_COLUMNS,
} from '../loaders/columns.js';
import { runEntitySync, type EntitySyncResult } from '../loaders/run-entity-sync.js';
import { ITEM_CARRY_OVER_OWNERS, ITEM_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { buildSyncVersion, insertSyncRun, type TargetEnv } from '../loaders/sync-runs.js';
import type { WowDbClient } from '../loaders/target-db.js';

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

export type ItemsSyncResult = EntitySyncResult;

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

  const validItemIds = new Set(extraction.items.map((row) => row.entry));

  return runEntitySync({
    wowDb,
    log,
    scopeTables: ITEM_SCOPE_TABLES,
    owners: ITEM_CARRY_OVER_OWNERS,
    syncVersion,
    runId,
    startedAt,
    redisUrl: options.redisUrl,
    redisKeyPrefix: options.redisKeyPrefix,
    successMessage: '同步成功',
    failedExtra: { limited },
    // 共享表整表重建：商人 / 容器 / 钓鱼 / 采集等其余来源的行从线上表原样带入
    transformCarryOver: (bundle) => {
      const { bundle: filtered, dropped } = limitCarryOverToItems(bundle, validItemIds);
      if (dropped > 0) {
        log.warn(
          { dropped },
          '共享表 carry-over 行引用了本轮不存在的物品，已剔除；归属管道下轮重建后对齐',
        );
      }
      return filtered;
    },
    write: async (carryOver) => {
      const loot = await extractCreatureLoot(worldDb);
      const sources = buildCreatureItemSources(loot, validItemIds);
      const disenchant = buildDisenchantLoot(loot, validItemIds);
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

      const insertedItems = await wowDb.insertMany(shadowName('wowdb_items'), ITEM_COLUMNS, items);
      const insertedSources = await wowDb.insertMany(
        shadowName('wowdb_item_sources'),
        ITEM_SOURCE_COLUMNS,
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

      return {
        gate: {
          expectedItems: limited ? null : extraction.totalSourceCount,
          expectedCreatures: null,
        },
        writeLog: {
          items: insertedItems,
          itemSources: insertedSources,
          lootIndex: insertedLoot,
          searchIndex: insertedSearch,
          carryOver: carryOverRowCounts(carryOver),
        },
      };
    },
  });
}
