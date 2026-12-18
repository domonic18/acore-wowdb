import type { ItemSourcesTable, ItemsTable, JsonValue } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  RACE_MASK_ALLIANCE,
  RACE_MASK_HORDE,
  expandSlotFilter,
  itemDetailJsonSchema,
  itemSourceExtraSchema,
  type ItemContainedIn,
  type ItemDetail,
  type ItemListQuery,
  type ItemSide,
  type ItemSort,
  type ItemSource,
  type ItemSummary,
  type PaginatedResult,
  type PaginationQuery,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';

const UNRESTRICTED_UINT32_MASK = 0xffffffff;

function normalizeUnsignedMask(mask: number): number {
  // 源库 -1（不限）存入 INT UNSIGNED 列为 0xffffffff，对外还原为契约语义 -1
  return mask === UNRESTRICTED_UINT32_MASK ? -1 : mask;
}

export function parseJsonColumn(raw: JsonValue | null): Record<string, unknown> {
  if (raw === null) return {};
  if (typeof raw === 'string') {
    const parsed: unknown = JSON.parse(raw);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

/** PG 的 LIKE / ILIKE 默认转义符同为 `\`（escapeLike 的转义在两边通用） */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export function toItemSummary(row: Selectable<ItemsTable>): ItemSummary {
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    descriptionZh: row.description_zh ?? '',
    icon: row.icon,
    displayId: row.display_id,
    quality: row.quality,
    itemClass: row.item_class,
    itemSubclass: row.item_subclass,
    inventoryType: row.inventory_type,
    itemLevel: row.item_level,
    requiredLevel: row.required_level,
    bonding: row.bonding,
    allowableClassMask: normalizeUnsignedMask(row.allowable_class_mask),
    allowableRaceMask: normalizeUnsignedMask(row.allowable_race_mask),
    itemSetId: row.item_set_id,
    sourceMask: row.source_mask,
    armor: row.armor,
    dps: row.dps,
    delay: row.delay,
    stats: {
      str: row.stat_str,
      agi: row.stat_agi,
      sta: row.stat_sta,
      int: row.stat_int,
      spi: row.stat_spi,
      sp: row.stat_sp,
      ap: row.stat_ap,
      crit: row.stat_crit,
      haste: row.stat_haste,
      hit: row.stat_hit,
      arp: row.stat_arp,
      resil: row.stat_resil,
    },
    cuFlags: row.cu_flags,
  };
}

export function toItemDetail(row: Selectable<ItemsTable>): ItemDetail {
  return {
    ...toItemSummary(row),
    descriptionEn: row.description_en ?? '',
    detail: itemDetailJsonSchema.parse(parseJsonColumn(row.detail_json)),
    model: null,
    previews: [],
  };
}

export function toItemSource(row: Selectable<ItemSourcesTable>): ItemSource {
  const extra = itemSourceExtraSchema.parse(parseJsonColumn(row.extra_json));
  return {
    sourceType: row.source_type,
    refType: row.ref_type,
    refId: row.ref_id,
    difficultyTag: row.difficulty_tag,
    zoneId: row.zone_id,
    dropChance: row.drop_chance,
    refNameZh: extra.refNameZh,
    refNameEn: extra.refNameEn,
    refLevel: extra.refLevel,
  };
}

const SORT_COLUMNS: Record<ItemSort, { column: keyof ItemsTable; direction: 'asc' | 'desc' }> = {
  id: { column: 'id', direction: 'asc' },
  '-id': { column: 'id', direction: 'desc' },
  ilvl: { column: 'item_level', direction: 'asc' },
  '-ilvl': { column: 'item_level', direction: 'desc' },
  quality: { column: 'quality', direction: 'asc' },
  '-quality': { column: 'quality', direction: 'desc' },
  name: { column: 'name_zh', direction: 'asc' },
  '-name': { column: 'name_zh', direction: 'desc' },
  requiredLevel: { column: 'required_level', direction: 'asc' },
  '-requiredLevel': { column: 'required_level', direction: 'desc' },
};

/**
 * 阵营筛选（与 shared getItemSide 同口径）：允许位里同时含联盟与部落种族、或不含任何玩家种族位（含 0 / 0xffffffff）为 both；
 * 只含一方即该阵营。裸 sql 片段不会被 Kysely 自动加括号，含 OR 的分支必须自带括号，否则会绕过并列的 WHERE 条件。
 */
function sideCondition(side: ItemSide) {
  const allianceBits = sql<number>`(allowable_race_mask & ${RACE_MASK_ALLIANCE})`;
  const hordeBits = sql<number>`(allowable_race_mask & ${RACE_MASK_HORDE})`;
  switch (side) {
    case 'alliance':
      return sql<boolean>`${allianceBits} <> 0 AND ${hordeBits} = 0`;
    case 'horde':
      return sql<boolean>`${hordeBits} <> 0 AND ${allianceBits} = 0`;
    case 'both':
      return sql<boolean>`((${allianceBits} = 0 AND ${hordeBits} = 0) OR (${allianceBits} <> 0 AND ${hordeBits} <> 0))`;
  }
}

export async function listItems(query: ItemListQuery): Promise<PaginatedResult<ItemSummary>> {
  const db = getDb();
  let base = db
    .selectFrom('wowdb_items')
    .where(sql<boolean>`(cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`);

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [eb('name_zh', 'ilike', likePattern), eb('name_en', 'ilike', likePattern)];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.class !== undefined) base = base.where('item_class', '=', query.class);
  if (query.subclass !== undefined) base = base.where('item_subclass', 'in', query.subclass);
  if (query.glyphType !== undefined) {
    const glyphType = query.glyphType - 1;
    base = base.where(
      sql<boolean>`EXISTS (SELECT 1 FROM wowdb_glyphs g WHERE g.item_id = wowdb_items.id AND g.glyph_type = ${glyphType})`,
    );
  }
  if (query.quality !== undefined) base = base.where('quality', 'in', query.quality);
  if (query.minIlvl !== undefined) base = base.where('item_level', '>=', query.minIlvl);
  if (query.maxIlvl !== undefined) base = base.where('item_level', '<=', query.maxIlvl);
  if (query.slot !== undefined) {
    base = base.where('inventory_type', 'in', [...new Set(query.slot.flatMap(expandSlotFilter))]);
  }
  if (query.bonding !== undefined) base = base.where('bonding', '=', query.bonding);
  if (query.minReqLevel !== undefined) base = base.where('required_level', '>=', query.minReqLevel);
  if (query.maxReqLevel !== undefined) base = base.where('required_level', '<=', query.maxReqLevel);
  if (query.side !== undefined) base = base.where(sideCondition(query.side));

  const sortSpec = SORT_COLUMNS[query.sort];
  const offset = (query.page - 1) * query.pageSize;

  let dataQuery = base.selectAll().orderBy(sortSpec.column, sortSpec.direction);
  if (sortSpec.column === 'quality') {
    dataQuery = dataQuery.orderBy('item_level', 'desc');
  }
  if (sortSpec.column !== 'id') {
    dataQuery = dataQuery.orderBy('id', 'asc');
  }

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    dataQuery.limit(query.pageSize).offset(offset).execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toItemSummary),
  };
}

export async function findItemById(id: number): Promise<ItemDetail | null> {
  const row = await getDb()
    .selectFrom('wowdb_items')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirst();
  return row ? toItemDetail(row) : null;
}

/** 同模型：排除占位隐藏项与自身，按装等降序；idx_display 支撑 */
export async function findSameModelItems(
  displayId: number,
  excludeItemId: number,
  limit = 50,
): Promise<ItemSummary[]> {
  const rows = await getDb()
    .selectFrom('wowdb_items')
    .selectAll()
    .where('display_id', '=', displayId)
    .where('id', '!=', excludeItemId)
    .where(sql<boolean>`(cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`)
    .orderBy('item_level', 'desc')
    .orderBy('id', 'asc')
    .limit(limit)
    .execute();
  return rows.map(toItemSummary);
}

export async function findItemSources(
  itemId: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<ItemSource>> {
  const db = getDb();
  const base = db.selectFrom('wowdb_item_sources').where('item_id', '=', itemId);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll()
      .orderBy('drop_chance', 'desc')
      .orderBy('ref_id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows.map(toItemSource),
  };
}

/** 包含于：loot_index(loot_type='item') 以容器物品 ID 为 source_id，反查包含该物品的锁盒 / 包裹 */
export async function findItemContainedIn(
  itemId: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<ItemContainedIn>> {
  const db = getDb();
  const base = db
    .selectFrom('wowdb_loot_index as loot')
    .innerJoin('wowdb_items as item', 'item.id', 'loot.source_id')
    .where('loot.loot_type', '=', 'item')
    .where('loot.item_id', '=', itemId);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .select([
        'loot.source_id as item_id',
        'item.name_zh as name_zh',
        'item.name_en as name_en',
        'item.icon as icon',
        'item.quality as quality',
        'item.item_level as item_level',
        'loot.drop_chance as drop_chance',
        'loot.min_count as min_count',
        'loot.max_count as max_count',
      ])
      .orderBy('loot.drop_chance', 'desc')
      .orderBy('loot.source_id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows.map((row) => ({
      itemId: row.item_id,
      nameZh: row.name_zh,
      nameEn: row.name_en,
      icon: row.icon,
      quality: row.quality,
      itemLevel: row.item_level,
      dropChance: row.drop_chance,
      minCount: row.min_count,
      maxCount: row.max_count,
    })),
  };
}
