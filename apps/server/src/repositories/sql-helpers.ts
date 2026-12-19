import type { JsonValue } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  RACE_MASK_ALLIANCE,
  RACE_MASK_HORDE,
  type ItemSide,
  type PaginatedResult,
  type PaginationQuery,
} from '@acore-wowdb/shared';
import {
  sql,
  type ExpressionBuilder,
  type ReferenceExpression,
  type SelectQueryBuilder,
} from 'kysely';

/** PG 的 LIKE / ILIKE 默认转义符同为 `\`（escapeLike 的转义在两边通用） */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** jsonb 对象列解析：非对象（null / 数组 / 标量）回退为空对象，Schema parse 再兜默认值 */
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

/** jsonb 列宽松解析（兼容字符串形式）：非法 JSON 字符串回 null，其余原样（缺省 null） */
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

/** JSON 正整数 ID 数组（如 rank_spell_ids_json / difficulty_ids_json），过滤 0 / 负数 / 小数 / 非数字 */
export function parsePositiveIdList(raw: JsonValue | null): number[] {
  const parsed = parseJsonLoose(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (value): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0,
  );
}

/** 去重保序的调用点汇总：过滤 null / undefined / 非正数 */
export function uniquePositive(values: readonly (number | null | undefined)[]): number[] {
  return [
    ...new Set(values.filter((value): value is number => typeof value === 'number' && value > 0)),
  ];
}

/** 列表可见性过滤：CU_FLAGS.EXCLUDE_FOR_LISTVIEW 置位的行为隐藏（弃用物品 / disables / 不可接任务等） */
export function visibleOnly(alias?: string) {
  const flags = alias === undefined ? sql.ref('cu_flags') : sql.ref(`${alias}.cu_flags`);
  return sql<boolean>`(${flags} & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`;
}

/**
 * 关键词 → 名称 ILIKE OR 纯数字 ID 精确匹配；columns 按调用方表前缀传引用（如 'spell.name_zh'）。
 * idColumn 可省（只按名称匹配），也可指向非主键 ID 语义列（如坐骑按 spell_id 匹配纯数字）。
 */
export function keywordCondition<DB, TB extends keyof DB>(
  eb: ExpressionBuilder<DB, TB>,
  keyword: string,
  columns: readonly ReferenceExpression<DB, TB>[],
  idColumn?: ReferenceExpression<DB, TB>,
) {
  const likePattern = `%${escapeLike(keyword)}%`;
  const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
  const conditions = columns.map((column) => eb(column, 'ilike', likePattern));
  if (idColumn !== undefined && numericId !== null && Number.isSafeInteger(numericId)) {
    conditions.push(eb(idColumn, '=', numericId));
  }
  return eb.or(conditions);
}

/**
 * 阵营筛选（与 shared getItemSide 同口径）：允许位里同时含联盟与部落种族、或不含任何玩家种族位（含 0 / 0xffffffff）为 both；
 * 只含一方即该阵营。裸 sql 片段不会被 Kysely 自动加括号，含 OR 的分支必须自带括号，否则会绕过并列的 WHERE 条件。
 * 默认按无前缀 allowable_race_mask 列判定；坐骑传 column='item.allowable_race_mask' 按缰绳物品判定，
 * nullColumn='mount.item_id' 表示无缰绳物品无法判断阵营、both 恒真。
 */
export function sideCondition(
  side: ItemSide,
  options: { column?: string; nullColumn?: string } = {},
) {
  const column = sql.ref(options.column ?? 'allowable_race_mask');
  const allianceBits = sql<number>`(${column} & ${RACE_MASK_ALLIANCE})`;
  const hordeBits = sql<number>`(${column} & ${RACE_MASK_HORDE})`;
  switch (side) {
    case 'alliance':
      return sql<boolean>`${allianceBits} <> 0 AND ${hordeBits} = 0`;
    case 'horde':
      return sql<boolean>`${hordeBits} <> 0 AND ${allianceBits} = 0`;
    case 'both': {
      const both = sql<boolean>`((${allianceBits} = 0 AND ${hordeBits} = 0) OR (${allianceBits} <> 0 AND ${hordeBits} <> 0))`;
      return options.nullColumn === undefined
        ? both
        : sql<boolean>`(${sql.ref(options.nullColumn)} IS NULL OR ${both})`;
    }
  }
}

/**
 * count + 分页取行共用同一份 WHERE：query 需已带 select 与 orderBy；
 * 计数查询清掉 select / orderBy 改为 countAll，避免为计数保留无用排序列。
 * mapRows 允许异步，支持「先取当前页行、再按行 id 批量补字段」（如法术训练费用）。
 */
export async function paginateQuery<DB, TB extends keyof DB, O extends object, T>(
  query: SelectQueryBuilder<DB, TB, O>,
  pagination: PaginationQuery,
  mapRows: (rows: O[]) => readonly T[] | Promise<readonly T[]>,
): Promise<PaginatedResult<T>> {
  const offset = (pagination.page - 1) * pagination.pageSize;
  // DB / TB 是泛型参数时 Kysely 无法收窄回调 select 的返回类型，这里显式声明计数行形状
  const countQuery = query
    .clearSelect()
    .clearOrderBy()
    .select((eb) => eb.fn.countAll<number>().as('total')) as unknown as SelectQueryBuilder<
    DB,
    TB,
    { total: number }
  >;
  const [countRow, rows] = await Promise.all([
    countQuery.executeTakeFirst(),
    query.limit(pagination.pageSize).offset(offset).execute(),
  ]);
  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: [...(await mapRows(rows))],
  };
}
