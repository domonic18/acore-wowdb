import type { SearchIndexTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  type PaginatedResult,
  type SearchHit,
  type SearchQuery,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { escapeLike } from './item.repo.js';

const CJK_ONLY_RE = /^[㐀-鿿\s]+$/;

export function toSearchHit(row: Selectable<SearchIndexTable>): SearchHit {
  return {
    entityType: row.entity_type,
    entityId: row.entity_id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    subTextZh: row.sub_text_zh,
    icon: row.icon,
    quality: row.quality,
    itemLevel: row.item_level,
    reqLevel: row.req_level,
  };
}

/** 仅当全为中文且每段 ≥ 2 字（对齐 ngram_token_size=2）时走 ngram 全文索引 */
function buildNgramBooleanQuery(keyword: string): string | null {
  if (!CJK_ONLY_RE.test(keyword)) return null;
  const tokens = keyword.split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || tokens.some((token) => token.length < 2)) return null;
  return tokens.map((token) => `+"${token}"`).join(' ');
}

export async function searchEntities(query: SearchQuery): Promise<PaginatedResult<SearchHit>> {
  const db = getDb();
  const keyword = query.q;
  const likePattern = `%${escapeLike(keyword)}%`;
  const prefixPattern = `${escapeLike(keyword)}%`;
  const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
  const ngramQuery = buildNgramBooleanQuery(keyword);

  let base = db
    .selectFrom('wowdb_search_index')
    .where(sql<boolean>`(cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`);

  if (query.type !== undefined) {
    base = base.where('entity_type', '=', query.type);
  }

  if (numericId !== null && Number.isSafeInteger(numericId)) {
    base = base.where((eb) =>
      eb.or([
        eb('entity_id', '=', numericId),
        eb('name_zh', 'like', likePattern),
        eb('name_en', 'like', likePattern),
      ]),
    );
  } else if (ngramQuery !== null) {
    base = base.where(
      sql<boolean>`MATCH(name_zh, sub_text_zh) AGAINST (${ngramQuery} IN BOOLEAN MODE)`,
    );
  } else {
    base = base.where((eb) =>
      eb.or([
        eb('name_zh', 'like', likePattern),
        eb('name_en', 'like', likePattern),
        eb('sub_text_zh', 'like', likePattern),
      ]),
    );
  }

  const relevanceRank =
    numericId !== null && Number.isSafeInteger(numericId)
      ? sql<number>`CASE
          WHEN entity_id = ${numericId} THEN 0
          WHEN name_zh = ${keyword} THEN 1
          WHEN name_zh LIKE ${prefixPattern} THEN 2
          ELSE 3
        END`
      : sql<number>`CASE
          WHEN name_zh = ${keyword} OR name_en = ${keyword} THEN 0
          WHEN name_zh LIKE ${prefixPattern} OR name_en LIKE ${prefixPattern} THEN 1
          ELSE 2
        END`;

  const offset = (query.page - 1) * query.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll()
      .orderBy(relevanceRank, 'asc')
      .orderBy('popularity', 'desc')
      .orderBy('item_level', 'desc')
      .orderBy('entity_id', 'asc')
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toSearchHit),
  };
}
