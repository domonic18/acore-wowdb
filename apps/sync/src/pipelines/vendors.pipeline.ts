import type { ItemExtendedCostsTable, VendorsTable } from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildVendorRecords } from '../builders/vendor.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractLiveCreatures, extractLiveItems } from '../extractors/live.extractor.js';
import { extractItemExtendedCosts, extractVendors } from '../extractors/vendor.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { ITEM_SOURCE_COLUMNS } from '../loaders/columns.js';
import { runEntitySync, type EntitySyncResult } from '../loaders/run-entity-sync.js';
import { VENDOR_CARRY_OVER_OWNERS, VENDOR_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { buildSyncVersion, insertSyncRun, type TargetEnv } from '../loaders/sync-runs.js';
import type { WowDbClient } from '../loaders/target-db.js';

const VENDOR_COLUMNS: readonly (keyof Omit<VendorsTable, 'id'>)[] = [
  'creature_id',
  'item_id',
  'extended_cost_id',
  'max_count',
  'incr_time_sec',
  'buy_price',
];

const EXTENDED_COST_COLUMNS: readonly (keyof ItemExtendedCostsTable)[] = [
  'id',
  'honor_points',
  'arena_points',
  'req_arena_rating',
  'req_items_json',
];

export interface VendorsSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  /** 限量冒烟：线上物品 / 生物只是子集，货架行数不与源库全量比对（本管道自身不限行） */
  readonly limited?: boolean;
}

export type VendorsSyncResult = EntitySyncResult;

/**
 * 商人端到端同步：npc_vendor ⋈ BuyPrice → 影子表写入 → 质量守卫 → 原子切表；
 * 货架与 vendor 来源只保留线上 wowdb_items / wowdb_creatures 已有者（守卫要求外键命中），
 * source_mask 由 items 管道最后叠加，因此全量同步把本管道排在 items 之前。
 */
export async function runVendorsSync(
  worldDb: WorldDbClient,
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: VendorsSyncOptions,
  log: Logger,
): Promise<VendorsSyncResult> {
  const startedAt = Date.now();

  const [extraction, extendedCosts] = await Promise.all([
    extractVendors(worldDb),
    extractItemExtendedCosts(dbcSource),
  ]);
  log.info(
    { vendors: extraction.vendors.length, extendedCosts: extendedCosts.records.length },
    '商人抽取完成',
  );

  const syncVersion = buildSyncVersion(extraction.sourceAnchor, extendedCosts.dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: extraction.sourceAnchor,
    dbcFingerprint: extendedCosts.dbcFingerprint,
  });

  return runEntitySync({
    wowDb,
    log,
    scopeTables: VENDOR_SCOPE_TABLES,
    owners: VENDOR_CARRY_OVER_OWNERS,
    syncVersion,
    runId,
    startedAt,
    redisUrl: options.redisUrl,
    redisKeyPrefix: options.redisKeyPrefix,
    successMessage: '商人同步成功',
    write: async () => {
      const [liveItems, liveCreatures] = await Promise.all([
        extractLiveItems(wowDb),
        extractLiveCreatures(wowDb),
      ]);
      const built = buildVendorRecords(extraction.vendors, {
        liveCreatures,
        liveItems,
        extendedCostIds: new Set(extendedCosts.records.map((row) => row.id)),
      });
      log.info(
        {
          ...built.skipped,
          vendors: built.vendorRecords.length,
          itemSources: built.itemSourceRows.length,
        },
        '商人构建完成',
      );

      const insertedVendors = await wowDb.insertMany(
        shadowName('wowdb_vendors'),
        VENDOR_COLUMNS,
        built.vendorRecords,
      );
      const insertedCosts = await wowDb.insertMany(
        shadowName('wowdb_item_extended_costs'),
        EXTENDED_COST_COLUMNS,
        extendedCosts.records,
      );
      const insertedSources = await wowDb.insertMany(
        shadowName('wowdb_item_sources'),
        ITEM_SOURCE_COLUMNS,
        built.itemSourceRows,
      );

      return {
        gate: {
          expectedItems: null,
          expectedCreatures: null,
          expectedVendors: options.limited ? null : extraction.totalSourceCount,
        },
        stats: { ...built.skipped },
        writeLog: {
          vendors: insertedVendors,
          extendedCosts: insertedCosts,
          itemSources: insertedSources,
        },
      };
    },
  });
}
