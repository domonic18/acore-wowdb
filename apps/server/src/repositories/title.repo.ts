import type { TitlesTable } from '@acore-wowdb/db';
import {
  titleSourceJsonSchema,
  type PaginatedResult,
  type TitleDetail,
  type TitleListQuery,
  type TitleSummary,
} from '@acore-wowdb/shared';
import type { Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { keywordCondition, paginateQuery, parseJsonLoose } from './sql-helpers.js';

export type TitleRow = Selectable<TitlesTable>;

export function toTitleSummary(row: TitleRow): TitleSummary {
  return {
    id: row.id,
    nameMaleZh: row.name_male_zh,
    nameFemaleZh: row.name_female_zh,
    nameEn: row.name_en,
    side: row.side,
  };
}

export async function listTitles(query: TitleListQuery): Promise<PaginatedResult<TitleSummary>> {
  let base = getDb().selectFrom('wowdb_titles as title');

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    base = base.where((eb) =>
      keywordCondition(
        eb,
        keyword,
        ['title.name_male_zh', 'title.name_female_zh', 'title.name_en'],
        'title.id',
      ),
    );
  }

  if (query.side !== undefined) base = base.where('title.side', '=', query.side);

  const dataQuery = base.selectAll('title').orderBy('title.id', 'asc');

  return paginateQuery(dataQuery, query, (rows) => rows.map(toTitleSummary));
}

export async function findTitleById(id: number): Promise<TitleRow | null> {
  return (
    (await getDb()
      .selectFrom('wowdb_titles')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()) ?? null
  );
}

export function toTitleDetail(row: TitleRow): TitleDetail {
  return {
    ...toTitleSummary(row),
    source: titleSourceJsonSchema.parse(parseJsonLoose(row.source_json) ?? {}),
  };
}
