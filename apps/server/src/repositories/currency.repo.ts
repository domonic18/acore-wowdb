import type { CurrenciesTable } from '@acore-wowdb/db';
import type {
  CategoryCount,
  CurrencyListQuery,
  CurrencySummary,
  PaginatedResult,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { keywordCondition, paginateQuery } from './sql-helpers.js';

export type CurrencyRow = Selectable<CurrenciesTable>;

export function toCurrencySummary(row: CurrencyRow): CurrencySummary {
  return {
    id: row.id,
    itemId: row.item_id,
    categoryId: row.category_id,
    categoryNameZh: row.category_name_zh,
    categoryNameEn: row.category_name_en,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    icon: row.icon,
    descriptionZh: row.description_zh,
  };
}

export async function listCurrencies(
  query: CurrencyListQuery,
): Promise<PaginatedResult<CurrencySummary>> {
  let base = getDb().selectFrom('wowdb_currencies as currency');

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    base = base.where((eb) =>
      keywordCondition(eb, keyword, ['currency.name_zh', 'currency.name_en'], 'currency.id'),
    );
  }

  if (query.category !== undefined) {
    base = base.where('currency.category_id', '=', query.category);
  }

  const dataQuery = base.selectAll('currency').orderBy('currency.id', 'asc');

  return paginateQuery(dataQuery, query, (rows) => rows.map(toCurrencySummary));
}

export async function findCurrencyById(id: number): Promise<CurrencyRow | null> {
  return (
    (await getDb()
      .selectFrom('wowdb_currencies')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()) ?? null
  );
}

/** 货币按分类分组计数；未归类归到 id=0 */
export async function findCurrencyCategories(): Promise<CategoryCount[]> {
  const rows = await getDb()
    .selectFrom('wowdb_currencies')
    .select((eb) => [
      'category_id',
      eb.fn.max('category_name_zh').as('name_zh'),
      eb.fn.max('category_name_en').as('name_en'),
      eb.fn.countAll<number>().as('cnt'),
    ])
    .groupBy('category_id')
    // 未归类（NULL → id=0）排最前：PG 的 ASC 默认 NULLS LAST，与 MySQL 口径相反
    .orderBy(sql`category_id ASC NULLS FIRST`)
    .execute();
  return rows.map((row) => ({
    id: row.category_id ?? 0,
    nameZh: row.name_zh ?? '',
    nameEn: row.name_en ?? '',
    count: Number(row.cnt),
  }));
}
