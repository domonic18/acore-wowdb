import type {
  TooltipBatchSummary,
  TooltipLine,
  TooltipLinePart,
  TooltipPayload,
  TooltipSocketColor,
} from '@acore-wowdb/shared';

import { BATCH_MAX_KEYS, BATCH_MAX_URL_LENGTH, chunkKeys } from './batcher.js';

/** 页面内存缓存上限：动态参数组合可能很多，超限即整体清空，避免无限增长 */
const CACHE_LIMIT = 500;
const PARTS_MAX = 12;
const ICON_URL_MAX_LENGTH = 256;
const ICON_URL_RE = /^https?:\/\/\S+\.(?:webp|png|jpe?g|gif)$/i;

/** 插槽色枚举的本地副本（embed 不可值导入 shared），client.test.ts 与 shared 契约做一致性断言 */
export const SOCKET_COLORS = ['meta', 'red', 'yellow', 'blue'] as const;

export interface TooltipClient {
  get(type: string, id: number, query: string): Promise<TooltipPayload | null>;
  summarize(keys: readonly string[]): Promise<TooltipBatchSummary[]>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** 可选字段逐项校验：不合法只丢弃该字段（仍按 text 完整渲染），不影响整条载荷 */
function sanitizeLine(line: Record<string, unknown>, text: string): TooltipLine {
  const out: TooltipLine = { text };
  if (typeof line.color === 'string') out.color = line.color;
  if (isInt(line.indent, 0, 4)) out.indent = line.indent;
  if (typeof line.right === 'string' && line.right && text.endsWith(line.right)) {
    out.right = line.right;
  }
  if (typeof line.small === 'string' && line.small && text.endsWith(line.small)) {
    out.small = line.small;
  }
  if (isInt(line.copper, 0, Number.MAX_SAFE_INTEGER)) out.copper = line.copper;
  if (
    typeof line.socket === 'string' &&
    (SOCKET_COLORS as readonly string[]).includes(line.socket)
  ) {
    out.socket = line.socket as TooltipSocketColor;
  }
  const rawParts: unknown = line.parts;
  if (
    Array.isArray(rawParts) &&
    rawParts.length <= PARTS_MAX &&
    rawParts.every((part) => isRecord(part) && typeof part.text === 'string')
  ) {
    const parts = rawParts.map((part) => {
      const sanitized: TooltipLinePart = { text: part.text as string };
      if (typeof part.color === 'string') sanitized.color = part.color;
      return sanitized;
    });
    if (parts.map((part) => part.text).join('') === text) out.parts = parts;
  }
  return out;
}

/**
 * 只校验 SDK 实际消费的字段（renderer / enhance 用到的 nameZh / quality / lines[].text 与摘要 key），
 * 不是完整契约校验：embed 不能值导入 shared 的 zod，且体积敏感。
 * 必填字段不合契约 → 整个载荷视为失败；可选字段不合契约 → 只丢弃该字段。
 */
function sanitizePayload(value: unknown): TooltipPayload | null {
  if (
    !isRecord(value) ||
    typeof value.nameZh !== 'string' ||
    typeof value.quality !== 'number' ||
    !Array.isArray(value.lines)
  ) {
    return null;
  }
  const lines: TooltipLine[] = [];
  for (const line of value.lines) {
    if (!isRecord(line) || typeof line.text !== 'string') return null;
    lines.push(sanitizeLine(line, line.text));
  }

  const payload = { ...value, lines } as TooltipPayload;
  if (
    typeof value.iconUrl !== 'string' ||
    value.iconUrl.length > ICON_URL_MAX_LENGTH ||
    !ICON_URL_RE.test(value.iconUrl)
  ) {
    delete payload.iconUrl;
  }
  return payload;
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
      const payload = sanitizePayload(await getJson(url));
      if (!payload) return null;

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
