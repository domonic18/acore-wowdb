import { z } from 'zod';

import { optionalInt, paginationQuerySchema } from './common.js';

/** `-` 前缀表示降序 */
export const ACHIEVEMENT_SORT_VALUES = ['id', '-id', 'points', '-points', 'name', '-name'] as const;
export type AchievementSort = (typeof ACHIEVEMENT_SORT_VALUES)[number];

export const achievementListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** Achievement_Category.dbc ID；含子分类的成就 */
  category: optionalInt(1, 65535),
  /** 1 联盟 / 2 部落 / 3 双方 */
  side: optionalInt(1, 3),
  sort: z.enum(ACHIEVEMENT_SORT_VALUES).default('id'),
});
export type AchievementListQuery = z.infer<typeof achievementListQuerySchema>;

const nonNegative = z.number().int().min(0);
const positive = z.number().int().positive();

export const achievementSummarySchema = z.object({
  id: positive,
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  descriptionZh: z.string().nullable(),
  categoryId: nonNegative,
  categoryNameZh: z.string().default(''),
  categoryNameEn: z.string().default(''),
  /** 根分类（Achievement_Category.parent_id = -1）落 null */
  parentCategoryId: positive.nullable(),
  points: nonNegative,
  /** Achievement.dbc Faction：-1 双方 / 0 部落 / 1 联盟 */
  side: nonNegative.max(3),
  icon: z.string(),
  rewardZh: z.string(),
});
export type AchievementSummary = z.infer<typeof achievementSummarySchema>;

export const achievementCriteriaSchema = z.object({
  id: positive,
  criteriaType: nonNegative,
  assetId: nonNegative,
  quantity: nonNegative,
  descriptionZh: z.string(),
  orderIndex: nonNegative,
});
export type AchievementCriteria = z.infer<typeof achievementCriteriaSchema>;

/** wowdb_achievements.detail_json 的结构：Achievement.dbc 原值，全部带默认值 */
export const achievementDetailJsonSchema = z.object({
  instanceId: nonNegative.default(0),
  uiOrder: nonNegative.default(0),
  minimumCriteria: nonNegative.default(0),
  sharesCriteria: nonNegative.default(0),
});
export type AchievementDetailJson = z.infer<typeof achievementDetailJsonSchema>;

export const achievementRefSchema = z.object({
  id: positive,
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  points: nonNegative,
  icon: z.string(),
});
export type AchievementRef = z.infer<typeof achievementRefSchema>;

export const achievementDetailSchema = achievementSummarySchema.extend({
  prevAchievement: achievementRefSchema.nullable(),
  criteria: z.array(achievementCriteriaSchema),
  detail: achievementDetailJsonSchema,
});
export type AchievementDetail = z.infer<typeof achievementDetailSchema>;

/** GET /achievements/categories 出参行：parent_id = -1 的根分类落 null，count 含子分类成就数 */
export const achievementCategorySchema = z.object({
  id: positive,
  parentId: positive.nullable(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  uiOrder: nonNegative,
  count: nonNegative,
});
export type AchievementCategory = z.infer<typeof achievementCategorySchema>;

export const achievementCategoryListSchema = z.object({
  categories: z.array(achievementCategorySchema),
});
export type AchievementCategoryList = z.infer<typeof achievementCategoryListSchema>;
