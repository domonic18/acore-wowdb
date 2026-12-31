import { z } from 'zod';

import { SKILL_SORT_VALUES } from '../constants/query.js';
import { optionalInt, paginationQuerySchema } from './common.js';

export const skillListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** SkillLineCategory.dbc ID */
  category: optionalInt(1, 255),
  sort: z.enum(SKILL_SORT_VALUES).default('id'),
});
export type SkillListQuery = z.infer<typeof skillListQuerySchema>;

const nonNegative = z.number().int().min(0);

export const skillSummarySchema = z.object({
  id: z.number().int().positive(),
  categoryId: nonNegative.nullable(),
  categoryNameZh: z.string().default(''),
  categoryNameEn: z.string().default(''),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  icon: z.string(),
});
export type SkillSummary = z.infer<typeof skillSummarySchema>;

export const skillDetailSchema = skillSummarySchema.extend({
  descriptionZh: z.string().nullable(),
});
export type SkillDetail = z.infer<typeof skillDetailSchema>;
