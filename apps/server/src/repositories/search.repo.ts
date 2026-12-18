import type { Database, SearchIndexTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  type McpSearchType,
  type PaginatedResult,
  type SearchHit,
  type SearchKeywordQuery,
  type SearchOverviewGroup,
  type SearchQuery,
  SEARCH_OVERVIEW_GROUP_LIMIT,
  SEARCH_SUGGEST_LIMIT,
} from '@acore-wowdb/shared';
import {
  sql,
  type Expression,
  type ExpressionBuilder,
  type Selectable,
  type SqlBool,
} from 'kysely';

import { getDb } from '../db/kysely.js';
import { escapeLike } from './item.repo.js';

type SearchIndexEb = ExpressionBuilder<Database, 'wowdb_search_index'>;
type SearchIndexRow = Selectable<SearchIndexTable>;
type EntityType = SearchHit['entityType'];

const CJK_ONLY_RE = /^[㐀-鿿\s]+$/;

export function toSearchHit(row: SearchIndexRow): SearchHit {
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

/** 仅当全为中文且每段 ≥ 2 字（pg_bigm 是 2-gram，单字用不上 GIN；pg_trgm 档 2 字词退化为顺序扫描）时走按 token 的 LIKE 路径 */
function buildCjkTokens(keyword: string): string[] | null {
  if (!CJK_ONLY_RE.test(keyword)) return null;
  const tokens = keyword.split(/\s+/).filter(Boolean);
  if (tokens.length === 0 || tokens.some((token) => token.length < 2)) return null;
  return tokens;
}

/** 关键词 → 匹配条件 + 相关度（精确 > 前缀 > 包含），列表 / 联想 / 总览共用同一口径 */
interface KeywordPlan {
  where: (eb: SearchIndexEb) => Expression<SqlBool>;
  relevance: ReturnType<typeof sql<number>>;
  numericId: number | null;
}

function buildKeywordPlan(keyword: string): KeywordPlan {
  const likePattern = `%${escapeLike(keyword)}%`;
  const prefixPattern = `${escapeLike(keyword)}%`;
  // 相关度的精确档不能直接用原文：`%` / `_` 会被当通配符、结尾的 `\` 会让 LIKE 报「转义符结尾」错误
  const exactKeyword = escapeLike(keyword);
  const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
  const safeNumericId = numericId !== null && Number.isSafeInteger(numericId) ? numericId : null;
  const cjkTokens = buildCjkTokens(keyword);

  let where: (eb: SearchIndexEb) => Expression<SqlBool>;
  if (safeNumericId !== null) {
    where = (eb) =>
      eb.or([
        eb('entity_id', '=', safeNumericId),
        eb('name_zh', 'ilike', likePattern),
        eb('name_en', 'ilike', likePattern),
      ]);
  } else if (cjkTokens !== null) {
    // 纯中文多 token：每 token 一组 (name_zh LIKE OR sub_text_zh LIKE) 走全文 GIN（ft_search_index_*：pg_bigm 或 migrate 降级出的 pg_trgm，缺失时顺序扫描），token 间 AND
    where = (eb) =>
      eb.and(
        cjkTokens.map((token) => {
          const tokenPattern = `%${escapeLike(token)}%`;
          return eb.or([
            eb('name_zh', 'like', tokenPattern),
            eb('sub_text_zh', 'like', tokenPattern),
          ]);
        }),
      );
  } else {
    // 混合 / 拉丁 / 单字：大小写不敏感包含匹配（无索引，16 万行顺序扫描可接受）
    where = (eb) =>
      eb.or([
        eb('name_zh', 'ilike', likePattern),
        eb('name_en', 'ilike', likePattern),
        eb('sub_text_zh', 'ilike', likePattern),
      ]);
  }

  const relevance =
    safeNumericId !== null
      ? sql<number>`CASE
          WHEN entity_id = ${safeNumericId} THEN 0
          WHEN name_zh ILIKE ${exactKeyword} THEN 1
          WHEN name_zh ILIKE ${prefixPattern} THEN 2
          ELSE 3
        END`
      : sql<number>`CASE
          WHEN name_zh ILIKE ${exactKeyword} OR name_en ILIKE ${exactKeyword} THEN 0
          WHEN name_zh ILIKE ${prefixPattern} OR name_en ILIKE ${prefixPattern} THEN 1
          ELSE 2
        END`;

  return { where, relevance, numericId: safeNumericId };
}

function visibleOnly() {
  return sql<boolean>`(cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`;
}

export async function searchEntities(query: SearchQuery): Promise<PaginatedResult<SearchHit>> {
  const db = getDb();
  const plan = buildKeywordPlan(query.q);

  let base = db.selectFrom('wowdb_search_index').where(visibleOnly());
  if (query.type !== undefined) {
    base = base.where('entity_type', '=', query.type);
  }
  base = base.where(plan.where);

  const offset = (query.page - 1) * query.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll()
      .orderBy(plan.relevance, 'asc')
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

/** MCP search_database 入参：类型子集（空 = 全部）与 includeHidden 仅 read_full 可置 true */
export interface McpSearchInput {
  readonly q: string;
  readonly types?: readonly McpSearchType[];
  readonly includeHidden: boolean;
  readonly limit: number;
}

export interface McpSearchResult {
  readonly total: number;
  readonly items: SearchHit[];
}

/** MCP 跨类型检索：口径与 searchEntities 一致，区别是支持多类型子集与 read_full 的隐藏行 */
export async function searchMcpRows(input: McpSearchInput): Promise<McpSearchResult> {
  const db = getDb();
  const plan = buildKeywordPlan(input.q);

  let base = db.selectFrom('wowdb_search_index');
  if (!input.includeHidden) base = base.where(visibleOnly());
  if (input.types !== undefined && input.types.length > 0) {
    base = base.where('entity_type', 'in', [...input.types]);
  }
  base = base.where(plan.where);

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll()
      .orderBy(plan.relevance, 'asc')
      .orderBy('popularity', 'desc')
      .orderBy('item_level', 'desc')
      .orderBy('entity_id', 'asc')
      .limit(input.limit)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    items: rows.map(toSearchHit),
  };
}

/** 包含匹配取前 limit 行（联想补齐用），口径与 searchEntities 完全一致 */
async function containsRows(
  plan: KeywordPlan,
  limit: number,
  entityType?: EntityType,
): Promise<SearchIndexRow[]> {
  let qb = getDb()
    .selectFrom('wowdb_search_index')
    .selectAll()
    .where(visibleOnly())
    .where(plan.where);
  if (entityType !== undefined) {
    qb = qb.where('entity_type', '=', entityType);
  }
  return qb
    .orderBy(plan.relevance, 'asc')
    .orderBy('popularity', 'desc')
    .orderBy('item_level', 'desc')
    .orderBy('entity_id', 'asc')
    .limit(limit)
    .execute();
}

/**
 * 联想：精确 ID 直达永远排第一；前缀命中优先（name_zh / name_en 各自走 lower() 表达式前缀索引，分两次查询
 * 避免 OR 退化成全表扫描；写成 `lower(col) LIKE 'abc%'` 而不是 ILIKE，因为 ILIKE 用不上 B-tree 前缀索引）；
 * 不足上限时用包含匹配补齐。
 */
export async function suggestEntities(query: SearchKeywordQuery): Promise<SearchHit[]> {
  const keyword = query.q;
  const db = getDb();
  const plan = buildKeywordPlan(keyword);
  const merged = new Map<string, SearchIndexRow>();

  const push = (rows: SearchIndexRow[]) => {
    for (const row of rows) {
      if (merged.size >= SEARCH_SUGGEST_LIMIT) return;
      merged.set(`${row.entity_type}:${row.entity_id}`, row);
    }
  };

  if (plan.numericId !== null) {
    push(
      await db
        .selectFrom('wowdb_search_index')
        .selectAll()
        .where(visibleOnly())
        .where('entity_id', '=', plan.numericId)
        .orderBy('popularity', 'desc')
        .limit(SEARCH_SUGGEST_LIMIT)
        .execute(),
    );
  }

  const prefix = `${escapeLike(keyword).toLowerCase()}%`;
  const lowered = keyword.toLowerCase();
  const exactFirst = sql<number>`CASE WHEN lower(name_zh) = ${lowered} THEN 0 ELSE 1 END`;
  for (const column of ['name_zh', 'name_en'] as const) {
    if (merged.size >= SEARCH_SUGGEST_LIMIT) break;
    push(
      await db
        .selectFrom('wowdb_search_index')
        .selectAll()
        .where(visibleOnly())
        .where(sql<boolean>`lower(${sql.ref(column)}) LIKE ${prefix}`)
        .orderBy(exactFirst, 'asc')
        .orderBy('popularity', 'desc')
        .orderBy('item_level', 'desc')
        .orderBy('entity_id', 'asc')
        .limit(SEARCH_SUGGEST_LIMIT)
        .execute(),
    );
  }

  if (merged.size < SEARCH_SUGGEST_LIMIT) {
    push(await containsRows(plan, SEARCH_SUGGEST_LIMIT));
  }

  return [...merged.values()].slice(0, SEARCH_SUGGEST_LIMIT).map(toSearchHit);
}

/** 搜索总览：单条窗口函数查询按 entity_type 分组取总数与首页行，无命中的类型不出现 */
export async function searchOverview(query: SearchKeywordQuery): Promise<SearchOverviewGroup[]> {
  const db = getDb();
  const plan = buildKeywordPlan(query.q);

  const ranked = db
    .selectFrom('wowdb_search_index')
    .selectAll()
    .select([
      sql<number>`ROW_NUMBER() OVER (PARTITION BY entity_type ORDER BY ${plan.relevance} ASC, popularity DESC, item_level DESC, entity_id ASC)`.as(
        'rn',
      ),
      sql<number>`COUNT(*) OVER (PARTITION BY entity_type)`.as('grp_total'),
      plan.relevance.as('rel'),
    ])
    .where(visibleOnly())
    .where(plan.where)
    .as('ranked');

  const rows = await db
    .selectFrom(ranked)
    .selectAll()
    .where('rn', '<=', SEARCH_OVERVIEW_GROUP_LIMIT)
    .orderBy('rel', 'asc')
    .orderBy('popularity', 'desc')
    .orderBy('item_level', 'desc')
    .orderBy('entity_id', 'asc')
    .execute();

  const groups = new Map<string, SearchOverviewGroup>();
  for (const row of rows) {
    const group = groups.get(row.entity_type) ?? {
      entityType: row.entity_type,
      total: Number(row.grp_total),
      items: [],
    };
    group.items.push(toSearchHit(row));
    groups.set(row.entity_type, group);
  }
  return [...groups.values()];
}
