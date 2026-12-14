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

/** 生成站内详情页绝对 URL */
export function buildEntityUrl(baseUrl: string, segment: string, id: number): string {
  return `${baseUrl.replace(/\/+$/, '')}/${segment}/${id}`;
}
