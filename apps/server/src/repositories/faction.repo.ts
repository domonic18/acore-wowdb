import type { FactionsTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  factionDetailJsonSchema,
  type FactionDetailJson,
  type FactionListQuery,
  type FactionSummary,
  type PaginatedResult,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { keywordCondition, paginateQuery, parseJsonLoose } from './sql-helpers.js';

export type FactionRow = Selectable<FactionsTable>;

/** 阵营行 + 父阵营名（列表与详情都 left join 父行；无父阵营时两列为 NULL） */
export interface FactionWithParentRow extends FactionRow {
  readonly parent_name_zh: string | null;
  readonly parent_name_en: string | null;
}

export function toFactionSummary(row: FactionWithParentRow): FactionSummary {
  return {
    id: row.id,
    parentFactionId: row.parent_faction_id,
    parentNameZh: row.parent_name_zh ?? '',
    parentNameEn: row.parent_name_en ?? '',
    nameZh: row.name_zh,
    nameEn: row.name_en,
    side: row.side,
    categoryId: row.category_id,
  };
}

/** 阵营表无 cu_flags 列：列表屏蔽标记只落在 search_index（无声望条阵营），详情仍可直达 */
const visibleFaction = sql<boolean>`NOT EXISTS (
  SELECT 1 FROM wowdb_search_index si
  WHERE si.entity_type = 'faction' AND si.entity_id = faction.id
    AND (si.cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) <> 0
)`;

type FactionSortColumn = 'faction.id' | 'faction.name_zh';

const FACTION_SORT_COLUMNS: Record<
  FactionListQuery['sort'],
  { column: FactionSortColumn; direction: 'asc' | 'desc' }
> = {
  id: { column: 'faction.id', direction: 'asc' },
  '-id': { column: 'faction.id', direction: 'desc' },
  name: { column: 'faction.name_zh', direction: 'asc' },
  '-name': { column: 'faction.name_zh', direction: 'desc' },
};

export async function listFactions(
  query: FactionListQuery,
): Promise<PaginatedResult<FactionSummary>> {
  let base = getDb()
    .selectFrom('wowdb_factions as faction')
    .leftJoin('wowdb_factions as parent', 'parent.id', 'faction.parent_faction_id')
    .where(visibleFaction);

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    base = base.where((eb) =>
      keywordCondition(eb, keyword, ['faction.name_zh', 'faction.name_en'], 'faction.id'),
    );
  }

  if (query.side !== undefined) base = base.where('faction.side', '=', query.side);
  if (query.parentFactionId !== undefined) {
    base = base.where('faction.parent_faction_id', '=', query.parentFactionId);
  }

  const sortSpec = FACTION_SORT_COLUMNS[query.sort];

  const dataQuery = base
    .selectAll('faction')
    .select(['parent.name_zh as parent_name_zh', 'parent.name_en as parent_name_en'])
    .orderBy(sortSpec.column, sortSpec.direction)
    .orderBy('faction.id', 'asc');

  return paginateQuery(dataQuery, query, (rows) => rows.map(toFactionSummary));
}

export type FactionDetailRow = FactionWithParentRow;

export async function findFactionDetailRow(id: number): Promise<FactionDetailRow | null> {
  return (
    (await getDb()
      .selectFrom('wowdb_factions as faction')
      .leftJoin('wowdb_factions as parent', 'parent.id', 'faction.parent_faction_id')
      .selectAll('faction')
      .select(['parent.name_zh as parent_name_zh', 'parent.name_en as parent_name_en'])
      .where('faction.id', '=', id)
      .executeTakeFirst()) ?? null
  );
}

export function parseFactionDetailJson(row: FactionRow): FactionDetailJson {
  return factionDetailJsonSchema.parse(parseJsonLoose(row.detail_json) ?? {});
}
