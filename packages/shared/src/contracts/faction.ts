import { z } from 'zod';

import { optionalInt, paginationQuerySchema } from './common.js';

/** `-` 前缀表示降序 */
export const FACTION_SORT_VALUES = ['id', '-id', 'name', '-name'] as const;
export type FactionSort = (typeof FACTION_SORT_VALUES)[number];

export const factionListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** 0 中立 / 1 联盟 / 2 部落 / 3 双方 */
  side: optionalInt(0, 3),
  /** 父阵营 ID（经典旧世 1118 / 燃烧的远征 980 / 巫妖王之怒 1097） */
  parentFactionId: optionalInt(1, 32767),
  sort: z.enum(FACTION_SORT_VALUES).default('id'),
});
export type FactionListQuery = z.infer<typeof factionListQuerySchema>;

const nonNegative = z.number().int().min(0);
const positive = z.number().int().positive();

export const factionSummarySchema = z.object({
  id: positive,
  parentFactionId: positive.nullable(),
  /** 父阵营名（列表「上级阵营」列直接展示），无父阵营为空串 */
  parentNameZh: z.string().default(''),
  parentNameEn: z.string().default(''),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  side: nonNegative.max(3),
  /** ReputationListID；无声望条的阵营为 null */
  categoryId: nonNegative.nullable(),
});
export type FactionSummary = z.infer<typeof factionSummarySchema>;

/** wowdb_factions.detail_json 的结构：Faction.dbc 声望原值，全部带默认值 */
export const factionDetailJsonSchema = z.object({
  reputationListId: z.number().int().default(-1),
  baseRepValues: z.array(z.number().int()).default([]),
  repFlags: z.array(z.number().int()).default([]),
  raceMasks: z.array(nonNegative).default([]),
  spilloverRateIn: z.number().default(0),
  spilloverRateOut: z.number().default(0),
  spilloverMaxRankIn: nonNegative.default(0),
  parentFactionCap: nonNegative.default(0),
});
export type FactionDetailJson = z.infer<typeof factionDetailJsonSchema>;

export const factionDetailSchema = factionSummarySchema.extend({
  descriptionZh: z.string().nullable(),
  detail: factionDetailJsonSchema,
});
export type FactionDetail = z.infer<typeof factionDetailSchema>;
