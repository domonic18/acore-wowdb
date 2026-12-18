import type { SkillLinesTable } from '@acore-wowdb/db';
import type {
  CategoryCount,
  PaginatedResult,
  SkillDetail,
  SkillListQuery,
  SkillSummary,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { keywordCondition, paginateQuery } from './sql-helpers.js';

export type SkillLineRow = Selectable<SkillLinesTable>;

export function toSkillSummary(row: SkillLineRow): SkillSummary {
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryNameZh: row.category_name_zh,
    categoryNameEn: row.category_name_en,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    icon: row.icon,
  };
}

type SkillSortColumn = 'skill.id' | 'skill.name_zh';

const SKILL_SORT_COLUMNS: Record<
  SkillListQuery['sort'],
  { column: SkillSortColumn; direction: 'asc' | 'desc' }
> = {
  id: { column: 'skill.id', direction: 'asc' },
  '-id': { column: 'skill.id', direction: 'desc' },
  name: { column: 'skill.name_zh', direction: 'asc' },
  '-name': { column: 'skill.name_zh', direction: 'desc' },
};

export async function listSkills(query: SkillListQuery): Promise<PaginatedResult<SkillSummary>> {
  let base = getDb().selectFrom('wowdb_skill_lines as skill');

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    base = base.where((eb) =>
      keywordCondition(eb, keyword, ['skill.name_zh', 'skill.name_en'], 'skill.id'),
    );
  }

  if (query.category !== undefined) base = base.where('skill.category_id', '=', query.category);

  const sortSpec = SKILL_SORT_COLUMNS[query.sort];

  const dataQuery = base
    .selectAll('skill')
    .orderBy(sortSpec.column, sortSpec.direction)
    .orderBy('skill.id', 'asc');

  return paginateQuery(dataQuery, query, (rows) => rows.map(toSkillSummary));
}

export async function findSkillLineById(id: number): Promise<SkillLineRow | null> {
  return (
    (await getDb()
      .selectFrom('wowdb_skill_lines')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()) ?? null
  );
}

/** 专业按分类分组计数（分类名为分组内任意一行的快照，同分类所有行一致）；未归类归到 id=0 */
export async function findSkillCategories(): Promise<CategoryCount[]> {
  const rows = await getDb()
    .selectFrom('wowdb_skill_lines')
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

export function toSkillDetail(row: SkillLineRow): SkillDetail {
  return { ...toSkillSummary(row), descriptionZh: row.description_zh };
}
