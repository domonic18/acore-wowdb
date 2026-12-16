import { z } from 'zod';

import { ITEM_SET_TYPES } from '../constants/game.js';
import { optionalInt, paginationQuerySchema } from './common.js';

/** `-` 前缀表示降序 */
export const ITEM_SET_SORT_VALUES = ['id', '-id', 'name', '-name', 'ilvl', '-ilvl'] as const;
export type ItemSetSort = (typeof ITEM_SET_SORT_VALUES)[number];

export const itemSetListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** 玩家职业 ID 1–11，服务端换算为 class_mask 位 */
  class: optionalInt(1, 11),
  setType: z.enum(ITEM_SET_TYPES).optional(),
  sort: z.enum(ITEM_SET_SORT_VALUES).default('id'),
});
export type ItemSetListQuery = z.infer<typeof itemSetListQuerySchema>;

const nonNegative = z.number().int().min(0);
const positive = z.number().int().positive();

export const itemSetSummarySchema = z.object({
  id: positive,
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  /** 部件物品 AllowableClass 按位或；-1（全职业）落库为无符号 4294967295 */
  classMask: nonNegative,
  setType: z.enum(ITEM_SET_TYPES),
  minItemLevel: nonNegative,
  maxItemLevel: nonNegative,
  pieceCount: nonNegative,
});
export type ItemSetSummary = z.infer<typeof itemSetSummarySchema>;

export const itemSetPieceSchema = z.object({
  itemId: positive,
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  icon: z.string(),
  quality: nonNegative.max(7),
  itemLevel: nonNegative,
  reqLevel: nonNegative,
  inventoryType: nonNegative.max(28),
});
export type ItemSetPiece = z.infer<typeof itemSetPieceSchema>;

export const itemSetBonusSchema = z.object({
  threshold: positive,
  spellId: positive,
  spellNameZh: z.string().default(''),
  spellNameEn: z.string().default(''),
  spellIcon: z.string().default(''),
  spellDescriptionZh: z.string().default(''),
});
export type ItemSetBonus = z.infer<typeof itemSetBonusSchema>;

/** wowdb_item_sets.items_json 的结构：需求专业技能 + 部件明细（同步器写入、服务端解析） */
export const itemSetItemsJsonSchema = z.object({
  requiredSkillId: nonNegative.default(0),
  requiredSkillRank: nonNegative.default(0),
  pieces: z.array(itemSetPieceSchema),
});
export type ItemSetItemsJson = z.infer<typeof itemSetItemsJsonSchema>;

/** wowdb_item_sets.bonuses_json 的结构 */
export const itemSetBonusesJsonSchema = z.array(itemSetBonusSchema);
export type ItemSetBonusesJson = z.infer<typeof itemSetBonusesJsonSchema>;

export const itemSetDetailSchema = itemSetSummarySchema.extend({
  pieces: z.array(itemSetPieceSchema),
  bonuses: z.array(itemSetBonusSchema),
  requiredSkillId: nonNegative,
  requiredSkillRank: nonNegative,
});
export type ItemSetDetail = z.infer<typeof itemSetDetailSchema>;

/** GET /items/:id/item-set 出参：物品不属于任何套装时 itemSet 为 null */
export const itemSetForItemSchema = z.object({
  itemSet: itemSetDetailSchema.nullable(),
});
export type ItemSetForItem = z.infer<typeof itemSetForItemSchema>;
