import type { ItemExtendedCostsTable, ItemSourcesTable, VendorsTable } from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildVendorRecords } from '../builders/vendor.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractLiveCreatures, extractLiveItems } from '../extractors/live.extractor.js';
import { extractItemExtendedCosts, extractVendors } from '../extractors/vendor.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { carryOverCounts, insertCarryOver, readCarryOver } from '../loaders/carry-over.js';
import { runQualityGate, type QualityGateResult } from '../loaders/quality-gate.js';
import { VENDOR_CARRY_OVER_OWNERS, VENDOR_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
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

export interface VendorsSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  /** 限量冒烟：线上物品 / 生物只是子集，货架行数不与源库全量比对（本管道自身不限行） */
  readonly limited?: boolean;
}

export interface VendorsSyncResult {
  readonly runId: number;
  readonly syncVersion: string;
  readonly gate: QualityGateResult;
  readonly durationMs: number;
  readonly redisPublished: boolean;
  readonly stats: Readonly<Record<string, unknown>>;
}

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

  try {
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

    const carryOver = await readCarryOver(wowDb, VENDOR_CARRY_OVER_OWNERS);

    await recreateShadowTables(wowDb, VENDOR_SCOPE_TABLES);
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
      SOURCE_COLUMNS,
      built.itemSourceRows,
    );
    await insertCarryOver(wowDb, carryOver);
    const carryOverRows = Object.values(carryOver).reduce(
      (sum, result) => sum + result.rows.length,
      0,
    );
    log.info(
      {
        vendors: insertedVendors,
        extendedCosts: insertedCosts,
        itemSources: insertedSources,
        carryOver: carryOverRows,
      },
      '影子表写入完成',
    );

    const gate = await runQualityGate(wowDb, {
      expectedItems: null,
      expectedCreatures: null,
      expectedVendors: options.limited ? null : extraction.totalSourceCount,
      tables: VENDOR_SCOPE_TABLES,
      carryOverCounts: carryOverCounts(carryOver),
    });
    for (const warning of gate.warnings) log.warn(warning);
    if (!gate.passed) throw new QualityGateError(gate.errors);

    await switchShadowTables(wowDb, VENDOR_SCOPE_TABLES);
    log.info({ tables: VENDOR_SCOPE_TABLES }, '原子切表完成');

    const redisPublished = await publishSyncVersion(
      options.redisUrl,
      options.redisKeyPrefix,
      syncVersion,
    );

    const durationMs = Date.now() - startedAt;
    const stats = {
      ...gate.metrics,
      ...built.skipped,
      warnings: gate.warnings,
      redisPublished,
    };
    await finishSyncRun(wowDb, runId, { status: 'succeeded', statsJson: stats, durationMs });
    log.info({ syncVersion, runId, durationMs, redisPublished }, '商人同步成功');

    return { runId, syncVersion, gate, durationMs, redisPublished, stats };
  } catch (error) {
    await dropShadowTables(wowDb, VENDOR_SCOPE_TABLES).catch((cleanupError: unknown) => {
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
