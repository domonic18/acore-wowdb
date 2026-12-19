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

export interface ApiRequestOptions {
  /** 仅内部端点（如 /api/internal/*）需要；公开契约 /api/v1 不携带鉴权头 */
  readonly headers?: Readonly<Record<string, string>>;
}

/** 数组按契约的 CSV 口径用逗号拼接 */
function withQuery(url: URL, query: Record<string, QueryValue>): URL {
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined) continue;
    url.searchParams.set(key, Array.isArray(value) ? value.map(String).join(',') : String(value));
  }
  return url;
}

async function send<T>(url: URL, options: ApiRequestOptions): Promise<T> {
  const response = await fetch(url, { headers: options.headers });
  if (!response.ok) {
    throw new ApiError(response.status, `请求失败（HTTP ${response.status}）`);
  }
  return (await response.json()) as T;
}

/** 唯一 HTTP 出口：UI 组件禁止裸调 fetch，一律经 features/<domain>/hooks.ts */
export async function apiGet<T>(path: string, query: Record<string, QueryValue> = {}): Promise<T> {
  const url = withQuery(new URL(`${env.apiBaseUrl}${path}`, window.location.origin), query);
  return send<T>(url, {});
}

/**
 * 同源绝对路径请求（以 / 开头，不含 apiBaseUrl 前缀）：供 /api/v1 公开契约之外的内部端点使用，
 * 是唯一允许携带鉴权头的出口；令牌由调用方从运行时输入取，绝不来自 VITE_*。
 */
export async function apiGetRaw<T>(
  absolutePath: string,
  query: Record<string, QueryValue> = {},
  options: ApiRequestOptions = {},
): Promise<T> {
  const url = withQuery(new URL(absolutePath, window.location.origin), query);
  return send<T>(url, options);
}
