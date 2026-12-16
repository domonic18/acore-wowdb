import type { JsonValue } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  type ItemVendor,
  type NpcSell,
  type PaginatedResult,
  type PaginationQuery,
} from '@acore-wowdb/shared';
import { sql } from 'kysely';

import { getDb } from '../db/kysely.js';

/** wowdb_vendors left join wowdb_item_extended_costs 的代价列；extended_cost_id = 0 时全为 null */
interface ExtendedCostRow {
  readonly cost_id: number | null;
  readonly honor_points: number | null;
  readonly arena_points: number | null;
  readonly req_arena_rating: number | null;
  readonly req_items_json: JsonValue | null;
}

const COST_COLUMNS = [
  'cost.id as cost_id',
  'cost.honor_points as honor_points',
  'cost.arena_points as arena_points',
  'cost.req_arena_rating as req_arena_rating',
  'cost.req_items_json as req_items_json',
] as const;

function parseReqItems(raw: JsonValue | null): { itemId: number; count: number }[] {
  const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(parsed)) return [];
  const result: { itemId: number; count: number }[] = [];
  for (const entry of parsed) {
    if (
      typeof entry === 'object' &&
      entry !== null &&
      'itemId' in entry &&
      'count' in entry &&
      typeof entry.itemId === 'number' &&
      typeof entry.count === 'number' &&
      entry.itemId > 0 &&
      entry.count >= 0
    ) {
      result.push({ itemId: entry.itemId, count: entry.count });
    }
  }
  return result;
}

/** 代价映射：无代价（extended_cost_id = 0）或代价缺失均为「仅金币」的全 0 */
function toExtendedCost(row: ExtendedCostRow) {
  return {
    id: Number(row.cost_id ?? 0),
    honorPoints: Number(row.honor_points ?? 0),
    arenaPoints: Number(row.arena_points ?? 0),
    reqArenaRating: Number(row.req_arena_rating ?? 0),
    reqItems: parseReqItems(row.req_items_json),
  };
}

export async function findNpcSells(
  creatureId: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcSell>> {
  const db = getDb();
  const base = db
    .selectFrom('wowdb_vendors as vendor')
    .innerJoin('wowdb_items as item', 'item.id', 'vendor.item_id')
    .leftJoin('wowdb_item_extended_costs as cost', 'cost.id', 'vendor.extended_cost_id')
    .where('vendor.creature_id', '=', creatureId);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .select([
        'vendor.item_id as item_id',
        'item.name_zh as name_zh',
        'item.name_en as name_en',
        'item.icon as icon',
        'item.quality as quality',
        'item.item_level as item_level',
        'vendor.buy_price as buy_price',
        'vendor.max_count as max_count',
        'vendor.incr_time_sec as incr_time_sec',
        ...COST_COLUMNS,
      ])
      .orderBy('item.item_class', 'asc')
      .orderBy('item.item_subclass', 'asc')
      .orderBy('item.name_zh', 'asc')
      .orderBy('vendor.item_id', 'asc')
      .orderBy('vendor.extended_cost_id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows.map((row) => ({
      ...toExtendedCost(row),
      itemId: row.item_id,
      nameZh: row.name_zh,
      nameEn: row.name_en,
      icon: row.icon,
      quality: row.quality,
      itemLevel: row.item_level,
      buyPrice: row.buy_price,
      maxCount: row.max_count,
      incrTimeSec: row.incr_time_sec,
    })),
  };
}

export async function findItemVendors(
  itemId: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<ItemVendor>> {
  const db = getDb();
  const base = db
    .selectFrom('wowdb_vendors as vendor')
    .innerJoin('wowdb_creatures as creature', 'creature.id', 'vendor.creature_id')
    .leftJoin('wowdb_zones as zone', 'zone.id', 'creature.zone_id')
    .leftJoin('wowdb_item_extended_costs as cost', 'cost.id', 'vendor.extended_cost_id')
    .where('vendor.item_id', '=', itemId)
    .where(sql<boolean>`(creature.cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .select([
        'vendor.creature_id as creature_id',
        'creature.name_zh as name_zh',
        'creature.name_en as name_en',
        'creature.sub_name_zh as sub_name_zh',
        'creature.zone_id as zone_id',
        'zone.name_zh as zone_name_zh',
        'zone.name_en as zone_name_en',
        'vendor.max_count as max_count',
        'vendor.incr_time_sec as incr_time_sec',
        'vendor.buy_price as buy_price',
        ...COST_COLUMNS,
      ])
      .orderBy('creature.name_zh', 'asc')
      .orderBy('vendor.creature_id', 'asc')
      .orderBy('vendor.extended_cost_id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows.map((row) => ({
      creatureId: row.creature_id,
      nameZh: row.name_zh,
      nameEn: row.name_en,
      subNameZh: row.sub_name_zh,
      zoneId: row.zone_id,
      zoneNameZh: row.zone_name_zh ?? '',
      zoneNameEn: row.zone_name_en ?? '',
      ...toExtendedCost(row),
      maxCount: row.max_count,
      incrTimeSec: row.incr_time_sec,
      buyPrice: row.buy_price,
    })),
  };
}
