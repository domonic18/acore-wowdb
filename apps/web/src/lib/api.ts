import { env } from './env';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export type QueryValue = string | number | boolean | readonly (string | number)[] | undefined;

/** 唯一 HTTP 出口：UI 组件禁止裸调 fetch，一律经 features/<domain>/hooks.ts；数组按契约的 CSV 口径用逗号拼接 */
export async function apiGet<T>(path: string, query: Record<string, QueryValue> = {}): Promise<T> {
  const url = new URL(`${env.apiBaseUrl}${path}`, window.location.origin);
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue;
    url.searchParams.set(key, Array.isArray(value) ? value.map(String).join(',') : String(value));
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new ApiError(response.status, `请求失败（HTTP ${response.status}）`);
  }
  return (await response.json()) as T;
}
