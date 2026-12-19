import type { ItemSetsTable } from '@acore-wowdb/db';
import {
  itemSetBonusesJsonSchema,
  itemSetItemsJsonSchema,
  type ItemSetDetail,
  type ItemSetListQuery,
  type ItemSetSummary,
  type PaginatedResult,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { keywordCondition, paginateQuery, parseJsonLoose } from './sql-helpers.js';

export type ItemSetRow = Selectable<ItemSetsTable>;

export function toItemSetSummary(row: ItemSetRow): ItemSetSummary {
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    classMask: Number(row.class_mask),
    setType: row.set_type,
    minItemLevel: row.min_item_level,
    maxItemLevel: row.max_item_level,
    pieceCount: row.piece_count,
  };
}

export function toItemSetDetail(row: ItemSetRow): ItemSetDetail {
  const items = itemSetItemsJsonSchema.parse(parseJsonLoose(row.items_json) ?? {});
  return {
    ...toItemSetSummary(row),
    pieces: items.pieces,
    bonuses: itemSetBonusesJsonSchema.parse(parseJsonLoose(row.bonuses_json) ?? []),
    requiredSkillId: items.requiredSkillId,
    requiredSkillRank: items.requiredSkillRank,
  };
}

type ItemSetSortColumn = 'item_set.id' | 'item_set.name_zh' | 'item_set.max_item_level';

const ITEM_SET_SORT_COLUMNS: Record<
  ItemSetListQuery['sort'],
  { column: ItemSetSortColumn; direction: 'asc' | 'desc' }
> = {
  id: { column: 'item_set.id', direction: 'asc' },
  '-id': { column: 'item_set.id', direction: 'desc' },
  name: { column: 'item_set.name_zh', direction: 'asc' },
  '-name': { column: 'item_set.name_zh', direction: 'desc' },
  ilvl: { column: 'item_set.max_item_level', direction: 'asc' },
  '-ilvl': { column: 'item_set.max_item_level', direction: 'desc' },
};

export async function listItemSets(
  query: ItemSetListQuery,
): Promise<PaginatedResult<ItemSetSummary>> {
  let base = getDb().selectFrom('wowdb_item_sets as item_set');

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    base = base.where((eb) =>
      keywordCondition(eb, keyword, ['item_set.name_zh', 'item_set.name_en'], 'item_set.id'),
    );
  }

  // 职业 ID 1–11 → AllowableClass 位（职业 1 = 位 0）
  if (query.class !== undefined) {
    const classMask = 1 << (query.class - 1);
    base = base.where(sql<boolean>`(item_set.class_mask & ${classMask}) <> 0`);
  }
  if (query.setType !== undefined) {
    base = base.where('item_set.set_type', '=', query.setType);
  }

  const sortSpec = ITEM_SET_SORT_COLUMNS[query.sort];

  const dataQuery = base
    .selectAll('item_set')
    .orderBy(sortSpec.column, sortSpec.direction)
    .orderBy('item_set.id', 'asc');

  return paginateQuery(dataQuery, query, (rows) => rows.map(toItemSetSummary));
}

export async function findItemSetById(id: number): Promise<ItemSetRow | null> {
  return (
    (await getDb()
      .selectFrom('wowdb_item_sets')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()) ?? null
  );
}

/** 兜底扫描：物品行 item_set_id 缺失时按套装部件清单反查（ItemSet.dbc 才是部件归属真相） */
export async function findItemSetContainingItem(itemId: number): Promise<ItemSetRow | null> {
  return (
    (await getDb()
      .selectFrom('wowdb_item_sets')
      .selectAll()
      .where(
        // jsonb 包含：pieces 数组里存在 itemId 等于该物品的部件对象（包含匹配只比较给出的键）
        sql<boolean>`items_json->'pieces' @> ${JSON.stringify([{ itemId }])}::jsonb`,
      )
      .orderBy('id', 'asc')
      .limit(1)
      .executeTakeFirst()) ?? null
  );
}
