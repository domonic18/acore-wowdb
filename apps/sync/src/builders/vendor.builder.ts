import type { ItemSourcesTable, VendorsTable } from '@acore-wowdb/db';
import { getSourceTypeMask, itemSourceExtraSchema } from '@acore-wowdb/shared';

import type { LiveCreatureRef, LiveItemRef } from '../extractors/live.extractor.js';
import type { VendorRow } from '../extractors/vendor.extractor.js';

export type VendorRecord = Omit<VendorsTable, 'id'>;
export type VendorItemSourceRecord = Omit<ItemSourcesTable, 'id'>;

export interface BuildVendorsContext {
  readonly liveCreatures: ReadonlyMap<number, LiveCreatureRef>;
  readonly liveItems: ReadonlyMap<number, LiveItemRef>;
  /** ItemExtendedCost.dbc 已入库的代价 ID；商人引用了缺失的代价时丢弃该行以保证外键 */
  readonly extendedCostIds: ReadonlySet<number>;
}

export interface BuildVendorsResult {
  readonly vendorRecords: VendorRecord[];
  readonly itemSourceRows: VendorItemSourceRecord[];
  readonly sourceMaskByItemId: Map<number, number>;
  readonly skipped: Readonly<
    Record<'missingItem' | 'missingCreature' | 'missingCost' | 'duplicate', number>
  >;
}

/**
 * 组装商人货架与 vendor 来源：仅保留线上 wowdb_items / wowdb_creatures 已有的实体，
 * 同一 (creature, item, extended_cost) 取首行（源表 slot 最小），item_sources 按 (creature, item) 去重。
 * 纯函数：零数据库 / 零文件 I/O。
 */
export function buildVendorRecords(
  vendors: readonly VendorRow[],
  ctx: BuildVendorsContext,
): BuildVendorsResult {
  const vendorRecords: VendorRecord[] = [];
  const itemSourceRows: VendorItemSourceRecord[] = [];
  const sourceMaskByItemId = new Map<number, number>();
  const skipped = { missingItem: 0, missingCreature: 0, missingCost: 0, duplicate: 0 };
  const seenVendorKeys = new Set<string>();
  const seenSourceKeys = new Set<string>();
  const mask = getSourceTypeMask('vendor');

  for (const row of vendors) {
    if (row.itemId <= 0 || !ctx.liveItems.has(row.itemId)) {
      skipped.missingItem++;
      continue;
    }
    const creature = ctx.liveCreatures.get(row.creatureId);
    if (!creature) {
      skipped.missingCreature++;
      continue;
    }
    if (row.extendedCostId !== 0 && !ctx.extendedCostIds.has(row.extendedCostId)) {
      skipped.missingCost++;
      continue;
    }

    const vendorKey = `${row.creatureId}:${row.itemId}:${row.extendedCostId}`;
    if (seenVendorKeys.has(vendorKey)) {
      skipped.duplicate++;
      continue;
    }
    seenVendorKeys.add(vendorKey);
    vendorRecords.push({
      creature_id: row.creatureId,
      item_id: row.itemId,
      extended_cost_id: row.extendedCostId,
      max_count: row.maxCount,
      incr_time_sec: row.incrTimeSec,
      buy_price: row.buyPrice,
    });

    const sourceKey = `${row.creatureId}:${row.itemId}`;
    if (seenSourceKeys.has(sourceKey)) continue;
    seenSourceKeys.add(sourceKey);
    itemSourceRows.push({
      item_id: row.itemId,
      source_type: 'vendor',
      ref_type: 'creature',
      ref_id: row.creatureId,
      difficulty_tag: '',
      zone_id: null,
      drop_chance: null,
      extra_json: itemSourceExtraSchema.parse({
        refNameZh: creature.nameZh,
        refNameEn: creature.nameEn,
        refLevel: creature.maxLevel,
      }),
    });
    sourceMaskByItemId.set(row.itemId, (sourceMaskByItemId.get(row.itemId) ?? 0) | mask);
  }

  return { vendorRecords, itemSourceRows, sourceMaskByItemId, skipped };
}
