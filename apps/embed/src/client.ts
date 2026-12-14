import type { TooltipBatchSummary, TooltipPayload } from '@acore-wowdb/shared';

import { BATCH_MAX_KEYS, BATCH_MAX_URL_LENGTH, chunkKeys } from './batcher.js';

/** 页面内存缓存上限：动态参数组合可能很多，超限即整体清空，避免无限增长 */
const CACHE_LIMIT = 500;

export interface TooltipClient {
  get(type: string, id: number, query: string): Promise<TooltipPayload | null>;
  summarize(keys: readonly string[]): Promise<TooltipBatchSummary[]>;
}

/** 所有请求失败一律静默降级为 null / 空数组，绝不向宿主页面抛错 */
export function createClient(baseUrl: string, fetchImpl: typeof fetch): TooltipClient {
  const root = baseUrl.replace(/\/+$/, '');
  const cache = new Map<string, TooltipPayload>();

  async function getJson<T>(url: string): Promise<T | null> {
    try {
      const response = await fetchImpl(url);
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      return null;
    }
  }

  return {
    async get(type: string, id: number, query: string): Promise<TooltipPayload | null> {
      const cacheKey = query ? `${type}:${id}?${query}` : `${type}:${id}`;
      const hit = cache.get(cacheKey);
      if (hit !== undefined) return hit;

      const suffix = query ? `?${query}` : '';
      const url = `${root}/api/v1/tooltip/${encodeURIComponent(type)}/${id}${suffix}`;
      const payload = await getJson<TooltipPayload>(url);
      if (payload === null) return null;

      if (cache.size >= CACHE_LIMIT) cache.clear();
      cache.set(cacheKey, payload);
      return payload;
    },

    async summarize(keys: readonly string[]): Promise<TooltipBatchSummary[]> {
      const prefix = `${root}/api/v1/tooltip/batch?keys=`;
      const chunks = chunkKeys(
        [...new Set(keys)].sort(),
        prefix,
        BATCH_MAX_KEYS,
        BATCH_MAX_URL_LENGTH,
      );
      const responses = await Promise.all(
        chunks.map((chunk) => getJson<TooltipBatchSummary[]>(`${prefix}${chunk.join(',')}`)),
      );
      return responses.flatMap((items) => items ?? []);
    },
  };
}
