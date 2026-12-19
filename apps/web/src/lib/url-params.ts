/**
 * 列表页共用的 URL 查询串解析 / 构造：筛选值只认合法形态，非法值回落默认值而不是透传给接口。
 */
export function parseOptionalInt(raw: string | null | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : undefined;
}

/** URL 里的 CSV 多选（quality=4,5）→ 去重数字列表；非法片段忽略 */
export function parseIntList(raw: string | null | undefined): number[] {
  if (!raw) return [];
  const values = raw
    .split(',')
    .map((part) => parseOptionalInt(part.trim()))
    .filter((value): value is number => value !== undefined);
  return [...new Set(values)];
}

export function parsePage(raw: string | null | undefined): number {
  return Math.max(1, parseOptionalInt(raw) ?? 1);
}

/** 区间外的整数视为未设置（如 `?side=9` 回落为不筛选） */
export function parseBoundedInt(
  raw: string | null | undefined,
  min: number,
  max: number,
): number | undefined {
  const value = parseOptionalInt(raw);
  return value !== undefined && value >= min && value <= max ? value : undefined;
}

export function parseEnum<T extends string>(
  raw: string | null | undefined,
  values: readonly T[],
  fallback: T,
): T {
  return parseOptionalEnum(raw, values) ?? fallback;
}

/** 非法的枚举值视为未设置（不进接口） */
export function parseOptionalEnum<T extends string>(
  raw: string | null | undefined,
  values: readonly T[],
): T | null {
  return raw && (values as readonly string[]).includes(raw) ? (raw as T) : null;
}

/** 与默认值相同的筛选不进 URL；空串 / undefined 一律丢弃 */
export function buildListParams(
  values: Readonly<Record<string, string | number | undefined>>,
  defaults: Readonly<Record<string, string | number>> = {},
): URLSearchParams {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === '') continue;
    if (defaults[key] === value) continue;
    next.set(key, String(value));
  }
  if (next.has('page') && next.get('page') === '1') next.delete('page');
  return next;
}
