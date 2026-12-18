import { z } from 'zod';

import {
  ENTITY_LIST_SEGMENTS,
  ENTITY_PATH_SEGMENTS,
  ENTITY_TYPES,
  type EntityType,
} from '../constants/game.js';

export const entityTypeSchema = z.enum(ENTITY_TYPES);

/** 分页统一常量（默认 20 条 / 硬上限 50 条，防止 LLM/爬虫拉爆响应体） */
export const PAGINATION = {
  defaultPageSize: 20,
  maxPageSize: 50,
} as const;

/** 路径 / 查询参数里的正整数 ID（无前导 0、不含符号），路由与服务端校验共用同一份正则 */
export const POSITIVE_ID_PATTERN = /^[1-9]\d*$/;

/** 详情路由 :id 入参 → 正整数；label 用于拼校验失败文案「<label> ID 必须为正整数」 */
export const positiveIdParamSchema = (label: string) =>
  z.string().regex(POSITIVE_ID_PATTERN, `${label} ID 必须为正整数`).transform(Number);

/** 列表类接口统一分页入参（pageSize 硬上限 50，防止 LLM/爬虫拉爆响应体） */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION.maxPageSize)
    .default(PAGINATION.defaultPageSize),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PaginatedResult<T> {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
}

/** 字典列表页侧栏的分类聚合行（专业 / 货币按分类分组计数）；未归类的行归到 id=0 */
export const categoryCountSchema = z.object({
  id: z.number().int().min(0),
  nameZh: z.string().default(''),
  nameEn: z.string().default(''),
  count: z.number().int().min(0),
});
export type CategoryCount = z.infer<typeof categoryCountSchema>;

export const categoryCountListSchema = z.object({
  categories: z.array(categoryCountSchema),
});
export type CategoryCountList = z.infer<typeof categoryCountListSchema>;

/** 列表筛选的整型入参：空串视为未传（URL Query 分享残留 `&type=&` 不得被强转成 0） */
export const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce.number().int().min(min).max(max).optional(),
  );

/** `z.coerce.boolean()` 会把 "false" 判成 true，查询串必须显式映射 */
export const optionalBoolean = z.preprocess((value) => {
  if (value === '' || value === undefined) return undefined;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return value;
}, z.boolean().optional());

/** chips 多选入参：`quality=4,5` 或重复参数 `quality=4&quality=5`；去重，空串 / 全空视为未传 */
export const optionalIntCsv = (min: number, max: number, maxItems: number) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === '') return undefined;
      const parts = Array.isArray(value) ? value : String(value).split(',');
      const nums = [
        ...new Set(
          parts
            .map((part) => String(part).trim())
            .filter((part) => /^\d+$/.test(part))
            .map(Number),
        ),
      ];
      return nums.length === 0 ? undefined : nums;
    },
    z.array(z.number().int().min(min).max(max)).min(1).max(maxItems).optional(),
  );

/** 详情页路由前缀（/item）；兼容重定向要把原始 id 串原样透传时用它拼接 */
export function entityDetailSegment(entityType: EntityType): string {
  return `/${ENTITY_PATH_SEGMENTS[entityType]}`;
}

/** 站内详情页路径（/item/49623）：web 链接、兼容重定向、MCP / Tooltip 的 URL 都只从这里拼 */
export function entityDetailPath(entityType: EntityType, id: number): string {
  return `${entityDetailSegment(entityType)}/${id}`;
}

/** 站内列表页路径（/items）：兼容重定向与流量归类从这里取段 */
export function entityListPath(entityType: EntityType): string {
  return `/${ENTITY_LIST_SEGMENTS[entityType]}`;
}

/** 生成站内详情页绝对 URL */
export function buildEntityUrl(baseUrl: string, entityType: EntityType, id: number): string {
  return `${baseUrl.replace(/\/+$/, '')}${entityDetailPath(entityType, id)}`;
}
