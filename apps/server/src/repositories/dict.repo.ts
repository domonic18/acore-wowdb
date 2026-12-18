import type {
  AchievementCategoriesTable,
  CurrenciesTable,
  EventsTable,
  FactionsTable,
  ItemSetsTable,
  JsonValue,
  SkillLinesTable,
  TitlesTable,
} from '@acore-wowdb/db';
import {
  CU_FLAGS,
  achievementDetailJsonSchema,
  eventDetailJsonSchema,
  factionDetailJsonSchema,
  itemSetBonusesJsonSchema,
  itemSetItemsJsonSchema,
  titleSourceJsonSchema,
  type AchievementCriteria,
  type AchievementDetailJson,
  type AchievementListQuery,
  type AchievementRef,
  type AchievementSummary,
  type CategoryCount,
  type CurrencyListQuery,
  type CurrencySummary,
  type EventListQuery,
  type EventSummary,
  type FactionDetailJson,
  type FactionListQuery,
  type FactionSummary,
  type ItemSetDetail,
  type ItemSetListQuery,
  type ItemSetSummary,
  type PaginatedResult,
  type SkillDetail,
  type SkillListQuery,
  type SkillSummary,
  type TitleDetail,
  type TitleListQuery,
  type TitleSummary,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { escapeLike } from './item.repo.js';

export function parseJsonLoose(raw: JsonValue | null): unknown {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return raw ?? null;
}

// ------------------------------------------------------------
// 套装
// ------------------------------------------------------------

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
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('item_set.name_zh', 'ilike', likePattern),
        eb('item_set.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('item_set.id', '=', numericId));
      }
      return eb.or(conditions);
    });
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
  const offset = (query.page - 1) * query.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll('item_set')
      .orderBy(sortSpec.column, sortSpec.direction)
      .orderBy('item_set.id', 'asc')
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toItemSetSummary),
  };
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

// ------------------------------------------------------------
// 成就
// ------------------------------------------------------------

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
    .where(sql<boolean>`(a.cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`);

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('a.name_zh', 'ilike', likePattern),
        eb('a.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('a.id', '=', numericId));
      }
      return eb.or(conditions);
    });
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
  const offset = (query.page - 1) * query.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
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
      .orderBy('a.id', 'asc')
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toAchievementSummary),
  };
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
    .where(sql<boolean>`(cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`)
    .groupBy('category_id')
    .execute();
  return new Map(rows.map((row) => [row.category_id, Number(row.cnt)]));
}

// ------------------------------------------------------------
// 阵营
// ------------------------------------------------------------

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
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('faction.name_zh', 'ilike', likePattern),
        eb('faction.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('faction.id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.side !== undefined) base = base.where('faction.side', '=', query.side);
  if (query.parentFactionId !== undefined) {
    base = base.where('faction.parent_faction_id', '=', query.parentFactionId);
  }

  const sortSpec = FACTION_SORT_COLUMNS[query.sort];
  const offset = (query.page - 1) * query.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll('faction')
      .select(['parent.name_zh as parent_name_zh', 'parent.name_en as parent_name_en'])
      .orderBy(sortSpec.column, sortSpec.direction)
      .orderBy('faction.id', 'asc')
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toFactionSummary),
  };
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

// ------------------------------------------------------------
// 专业
// ------------------------------------------------------------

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
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('skill.name_zh', 'ilike', likePattern),
        eb('skill.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('skill.id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.category !== undefined) base = base.where('skill.category_id', '=', query.category);

  const sortSpec = SKILL_SORT_COLUMNS[query.sort];
  const offset = (query.page - 1) * query.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll('skill')
      .orderBy(sortSpec.column, sortSpec.direction)
      .orderBy('skill.id', 'asc')
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toSkillSummary),
  };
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

// ------------------------------------------------------------
// 事件
// ------------------------------------------------------------

export type EventRow = Selectable<EventsTable>;

export function toEventSummary(row: EventRow): EventSummary {
  return {
    id: row.id,
    holidayId: row.holiday_id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    descriptionZh: row.description_zh,
    icon: row.icon,
    detail: eventDetailJsonSchema.parse(parseJsonLoose(row.detail_json) ?? {}),
  };
}

export async function listEvents(query: EventListQuery): Promise<PaginatedResult<EventSummary>> {
  let base = getDb().selectFrom('wowdb_events as event');

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('event.name_zh', 'ilike', likePattern),
        eb('event.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('event.id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  const offset = (query.page - 1) * query.pageSize;
  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll('event')
      .orderBy('event.id', 'asc')
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toEventSummary),
  };
}

export async function findEventById(id: number): Promise<EventRow | null> {
  return (
    (await getDb()
      .selectFrom('wowdb_events')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()) ?? null
  );
}

// ------------------------------------------------------------
// 头衔
// ------------------------------------------------------------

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
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('title.name_male_zh', 'ilike', likePattern),
        eb('title.name_female_zh', 'ilike', likePattern),
        eb('title.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('title.id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.side !== undefined) base = base.where('title.side', '=', query.side);

  const offset = (query.page - 1) * query.pageSize;
  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll('title')
      .orderBy('title.id', 'asc')
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toTitleSummary),
  };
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

// ------------------------------------------------------------
// 货币
// ------------------------------------------------------------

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
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('currency.name_zh', 'ilike', likePattern),
        eb('currency.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('currency.id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.category !== undefined) {
    base = base.where('currency.category_id', '=', query.category);
  }

  const offset = (query.page - 1) * query.pageSize;
  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll('currency')
      .orderBy('currency.id', 'asc')
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toCurrencySummary),
  };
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
