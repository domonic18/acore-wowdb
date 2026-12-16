import { z } from 'zod';

import { optionalInt, paginationQuerySchema } from './common.js';

export const titleListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** 0 中立 / 1 联盟 / 2 部落 / 3 双方 */
  side: optionalInt(0, 3),
});
export type TitleListQuery = z.infer<typeof titleListQuerySchema>;

const nonNegative = z.number().int().min(0);

/** wowdb_titles.source_json 的结构：CharTitles.dbc 原值 */
export const titleSourceJsonSchema = z.object({
  conditionId: nonNegative.default(0),
  maskId: nonNegative.default(0),
});
export type TitleSourceJson = z.infer<typeof titleSourceJsonSchema>;

export const titleSummarySchema = z.object({
  id: z.number().int().positive(),
  nameMaleZh: z.string().min(1),
  nameFemaleZh: z.string().default(''),
  nameEn: z.string().default(''),
  side: nonNegative.max(3),
});
export type TitleSummary = z.infer<typeof titleSummarySchema>;

export const titleDetailSchema = titleSummarySchema.extend({
  source: titleSourceJsonSchema,
});
export type TitleDetail = z.infer<typeof titleDetailSchema>;
