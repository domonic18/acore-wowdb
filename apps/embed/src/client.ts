import type { TooltipBatchSummary, TooltipPayload } from '@acore-wowdb/shared';

import { BATCH_MAX_KEYS, BATCH_MAX_URL_LENGTH, chunkKeys } from './batcher.js';

/** 页面内存缓存上限：动态参数组合可能很多，超限即整体清空，避免无限增长 */
const CACHE_LIMIT = 500;

export interface TooltipClient {
  get(type: string, id: number, query: string): Promise<TooltipPayload | null>;
  summarize(keys: readonly string[]): Promise<TooltipBatchSummary[]>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * 只校验 SDK 实际消费的字段（renderer / enhance 用到的 nameZh / quality / lines[].text 与摘要 key），
 * 不是完整契约校验：embed 不能值导入 shared 的 zod，且体积敏感。不合契约的载荷一律视为失败。
 */
function isTooltipPayload(value: unknown): value is TooltipPayload {
  if (!isRecord(value)) return false;
  return (
    typeof value.nameZh === 'string' &&
    typeof value.quality === 'number' &&
    Array.isArray(value.lines) &&
    value.lines.every((line) => isRecord(line) && typeof line.text === 'string')
  );
}

function isTooltipBatchSummary(value: unknown): value is TooltipBatchSummary {
  return (
    isRecord(value) &&
    typeof value.key === 'string' &&
    typeof value.nameZh === 'string' &&
    typeof value.quality === 'number'
  );
}

/** 所有请求失败（网络异常、非 2xx、JSON 解析失败、形状不符契约）一律静默降级为 null / 空数组，绝不向宿主页面抛错 */
export function createClient(baseUrl: string, fetchImpl: typeof fetch): TooltipClient {
  const root = baseUrl.replace(/\/+$/, '');
  const cache = new Map<string, TooltipPayload>();

  async function getJson(url: string): Promise<unknown> {
    try {
      const response = await fetchImpl(url);
      if (!response.ok) return null;
      return await response.json();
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
      const payload = await getJson(url);
      if (!isTooltipPayload(payload)) return null;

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
        chunks.map((chunk) => getJson(`${prefix}${chunk.join(',')}`)),
      );
      return responses.flatMap((items) =>
        Array.isArray(items) ? items.filter(isTooltipBatchSummary) : [],
      );
    },
  };
}
