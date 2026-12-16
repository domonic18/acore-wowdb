import { useSearchParams } from 'react-router';

export function parseOptionalInt(raw: string | null | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : undefined;
}

export function parsePage(raw: string | null | undefined): number {
  return Math.max(1, parseOptionalInt(raw) ?? 1);
}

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
  return raw && (values as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

function buildListParams(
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

/** 声音列表页的 URL 状态：筛选值只住在查询串里，改筛选一律回第 1 页 */
export function useListUrlState() {
  const [params, setParams] = useSearchParams();

  function update(
    filterValues: Readonly<Record<string, string | number | undefined>>,
    defaults: Readonly<Record<string, string | number>> = {},
  ) {
    setParams(buildListParams(filterValues, defaults), { replace: true });
  }

  function reset() {
    setParams({}, { replace: true });
  }

  function setPage(page: number) {
    const next = new URLSearchParams(params);
    if (page <= 1) next.delete('page');
    else next.set('page', String(page));
    setParams(next);
  }

  return { params, update, reset, setPage };
}
