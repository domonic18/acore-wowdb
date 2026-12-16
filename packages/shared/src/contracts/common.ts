import { z } from 'zod';

import { ENTITY_TYPES } from '../constants/game.js';

export const entityTypeSchema = z.enum(ENTITY_TYPES);

/** 列表类接口统一分页入参（pageSize 硬上限 50，防止 LLM/爬虫拉爆响应体） */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PaginatedResult<T> {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
}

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

/** 生成站内详情页绝对 URL */
export function buildEntityUrl(baseUrl: string, segment: string, id: number): string {
  return `${baseUrl.replace(/\/+$/, '')}/${segment}/${id}`;
}
