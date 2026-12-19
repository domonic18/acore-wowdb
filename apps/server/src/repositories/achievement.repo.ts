import type { AchievementCategoriesTable, JsonValue } from '@acore-wowdb/db';
import {
  achievementDetailJsonSchema,
  type AchievementCriteria,
  type AchievementDetailJson,
  type AchievementListQuery,
  type AchievementRef,
  type AchievementSummary,
  type PaginatedResult,
} from '@acore-wowdb/shared';
import type { Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { keywordCondition, paginateQuery, parseJsonLoose, visibleOnly } from './sql-helpers.js';

export interface AchievementSummaryRow {
  readonly id: number;
  readonly name_zh: string;
  readonly name_en: string;
  readonly description_zh: string | null;
  readonly category_id: number;
  readonly parent_category_id: number | null;
  readonly points: number;
  readonly side: number;
  readonly icon: string;
  readonly reward_zh: string;
  readonly category_name_zh: string | null;
  readonly category_name_en: string | null;
}

export interface AchievementRow extends AchievementSummaryRow {
  readonly prev_achievement_id: number | null;
  readonly achievement_flags: number;
  readonly cu_flags: number;
  readonly detail_json: JsonValue | null;
}

export interface AchievementRefRow {
  readonly id: number;
  readonly name_zh: string;
  readonly name_en: string;
  readonly points: number;
  readonly icon: string;
}

export function toAchievementSummary(row: AchievementSummaryRow): AchievementSummary {
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    descriptionZh: row.description_zh,
    categoryId: row.category_id,
    categoryNameZh: row.category_name_zh ?? '',
    categoryNameEn: row.category_name_en ?? '',
    parentCategoryId: row.parent_category_id,
    points: row.points,
    side: row.side,
    icon: row.icon,
    rewardZh: row.reward_zh,
  };
}

function toAchievementRef(row: AchievementRefRow): AchievementRef {
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    points: row.points,
    icon: row.icon,
  };
}

type AchievementSortColumn = 'a.id' | 'a.points' | 'a.name_zh';

const ACHIEVEMENT_SORT_COLUMNS: Record<
  AchievementListQuery['sort'],
  { column: AchievementSortColumn; direction: 'asc' | 'desc' }
> = {
  id: { column: 'a.id', direction: 'asc' },
  '-id': { column: 'a.id', direction: 'desc' },
  points: { column: 'a.points', direction: 'asc' },
  '-points': { column: 'a.points', direction: 'desc' },
  name: { column: 'a.name_zh', direction: 'asc' },
  '-name': { column: 'a.name_zh', direction: 'desc' },
};

export async function listAchievements(
  query: AchievementListQuery,
): Promise<PaginatedResult<AchievementSummary>> {
  let base = getDb()
    .selectFrom('wowdb_achievements as a')
    .leftJoin('wowdb_achievement_categories as c', 'c.id', 'a.category_id')
    .where(visibleOnly('a'));

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    base = base.where((eb) => keywordCondition(eb, keyword, ['a.name_zh', 'a.name_en'], 'a.id'));
  }

  // 分类筛选含子分类：命中本分类或挂在它下面的任一子分类
  const categoryId = query.category;
  if (categoryId !== undefined) {
    base = base.where((eb) =>
      eb.or([eb('a.category_id', '=', categoryId), eb('a.parent_category_id', '=', categoryId)]),
    );
  }
  if (query.side !== undefined) base = base.where('a.side', '=', query.side);

  const sortSpec = ACHIEVEMENT_SORT_COLUMNS[query.sort];

  const dataQuery = base
    .select([
      'a.id',
      'a.name_zh',
      'a.name_en',
      'a.description_zh',
      'a.category_id',
      'a.parent_category_id',
      'a.points',
      'a.side',
      'a.icon',
      'a.reward_zh',
      'c.name_zh as category_name_zh',
      'c.name_en as category_name_en',
    ])
    .orderBy(sortSpec.column, sortSpec.direction)
    .orderBy('a.id', 'asc');

  return paginateQuery(dataQuery, query, (rows) => rows.map(toAchievementSummary));
}

export interface AchievementDetailParts {
  readonly row: AchievementRow;
  readonly criteria: readonly AchievementCriteria[];
  readonly prev: AchievementRef | null;
}

export async function findAchievementRefs(ids: readonly number[]): Promise<AchievementRefRow[]> {
  if (ids.length === 0) return [];
  return getDb()
    .selectFrom('wowdb_achievements')
    .select(['id', 'name_zh', 'name_en', 'points', 'icon'])
    .where('id', 'in', [...ids])
    .execute();
}

export async function findAchievementDetailParts(
  id: number,
): Promise<AchievementDetailParts | null> {
  const row = await getDb()
    .selectFrom('wowdb_achievements as a')
    .leftJoin('wowdb_achievement_categories as c', 'c.id', 'a.category_id')
    .selectAll('a')
    .select(['c.name_zh as category_name_zh', 'c.name_en as category_name_en'])
    .where('a.id', '=', id)
    .executeTakeFirst();
  if (!row) return null;

  const prevId = row.prev_achievement_id;
  const [criteriaRows, prevRows] = await Promise.all([
    getDb()
      .selectFrom('wowdb_achievement_criteria')
      .selectAll()
      .where('achievement_id', '=', id)
      .orderBy('order_index', 'asc')
      .orderBy('id', 'asc')
      .execute(),
    prevId === null ? Promise.resolve([]) : findAchievementRefs([prevId]),
  ]);

  const criteria: AchievementCriteria[] = criteriaRows.map((c) => ({
    id: c.id,
    criteriaType: c.criteria_type,
    assetId: c.asset_id,
    quantity: c.quantity,
    descriptionZh: c.description_zh,
    orderIndex: c.order_index,
  }));
  const prevRow = prevRows[0];

  return { row, criteria, prev: prevRow ? toAchievementRef(prevRow) : null };
}

export function parseAchievementDetailJson(row: AchievementRow): AchievementDetailJson {
  return achievementDetailJsonSchema.parse(parseJsonLoose(row.detail_json) ?? {});
}

export type AchievementCategoryRow = Selectable<AchievementCategoriesTable>;

export async function findAchievementCategories(): Promise<AchievementCategoryRow[]> {
  return getDb()
    .selectFrom('wowdb_achievement_categories')
    .selectAll()
    .orderBy('ui_order', 'asc')
    .orderBy('id', 'asc')
    .execute();
}

/** 列表可见成就按直属分类计数（不含 EXCLUDE_FOR_LISTVIEW）；父分类的汇总在服务层沿分类树累加 */
export async function countVisibleAchievementsByCategory(): Promise<Map<number, number>> {
  const rows = await getDb()
    .selectFrom('wowdb_achievements')
    .select((eb) => ['category_id', eb.fn.countAll<number>().as('cnt')])
    .where(visibleOnly())
    .groupBy('category_id')
    .execute();
  return new Map(rows.map((row) => [row.category_id, Number(row.cnt)]));
}
