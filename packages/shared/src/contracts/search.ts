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
