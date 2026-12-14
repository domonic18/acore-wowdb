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

export type QueryValue = string | number | boolean | undefined;

/** 唯一 HTTP 出口：UI 组件禁止裸调 fetch，一律经 features/<domain>/hooks.ts */
export async function apiGet<T>(path: string, query: Record<string, QueryValue> = {}): Promise<T> {
  const url = new URL(`${env.apiBaseUrl}${path}`, window.location.origin);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new ApiError(response.status, `请求失败（HTTP ${response.status}）`);
  }
  return (await response.json()) as T;
}
