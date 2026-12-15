import { z } from 'zod';

import { ENTITY_TYPES } from '../constants/game.js';
import { paginationQuerySchema } from './common.js';

const nonNegative = z.number().int().min(0);

export const searchQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().min(1).max(50),
  type: z.enum(ENTITY_TYPES).optional(),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

/** 全站统一检索命中行（wowdb_search_index），仓储层 snake_case 列已映射为 camelCase */
export const searchHitSchema = z.object({
  entityType: z.enum(ENTITY_TYPES),
  entityId: z.number().int().positive(),
  nameZh: z.string(),
  nameEn: z.string().default(''),
  subTextZh: z.string().default(''),
  icon: z.string().default(''),
  /** 非物品实体（NPC / 区域等）为 -1 */
  quality: z.number().int().min(-1).max(7).default(-1),
  itemLevel: nonNegative,
  reqLevel: nonNegative,
});
export type SearchHit = z.infer<typeof searchHitSchema>;

/** 联想入参：与 searchQuerySchema 同口径的关键词上限 */
export const searchKeywordQuerySchema = z.object({
  q: z.string().trim().min(1).max(50),
});
export type SearchKeywordQuery = z.infer<typeof searchKeywordQuerySchema>;

export const SEARCH_SUGGEST_LIMIT = 10;
export const SEARCH_OVERVIEW_GROUP_LIMIT = 8;

/** 搜索框联想：跨实体类型混合的前 10 条（前缀命中优先） */
export const searchSuggestSchema = z.object({
  suggestions: z.array(searchHitSchema).max(SEARCH_SUGGEST_LIMIT),
});
export type SearchSuggest = z.infer<typeof searchSuggestSchema>;

/** 搜索总览：每种已上线实体类型各给总数 + 首页行，无命中的类型不出现 */
export const searchOverviewSchema = z.object({
  groups: z.array(
    z.object({
      entityType: z.enum(ENTITY_TYPES),
      total: nonNegative,
      items: z.array(searchHitSchema).max(SEARCH_OVERVIEW_GROUP_LIMIT),
    }),
  ),
});
export type SearchOverviewGroup = z.infer<typeof searchOverviewSchema>['groups'][number];
export type SearchOverview = z.infer<typeof searchOverviewSchema>;
