/**
 * 列表查询的纯数据常量：分页上限与各实体的排序取值。
 *
 * 刻意不依赖 zod（带 schema 的契约在 contracts/*）：前端只取排序取值与分页上限时，
 * 打包器可据此把契约模块整块剔除，不必把 zod 带进浏览器包。
 */

/** 分页统一常量（默认 20 条 / 硬上限 50 条，防止 LLM/爬虫拉爆响应体） */
export const PAGINATION = {
  defaultPageSize: 20,
  maxPageSize: 50,
} as const;

/** `-` 前缀表示降序 */
export const ACHIEVEMENT_SORT_VALUES = ['id', '-id', 'points', '-points', 'name', '-name'] as const;
export type AchievementSort = (typeof ACHIEVEMENT_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const FACTION_SORT_VALUES = ['id', '-id', 'name', '-name'] as const;
export type FactionSort = (typeof FACTION_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const ITEM_SORT_VALUES = [
  'id',
  '-id',
  'ilvl',
  '-ilvl',
  'quality',
  '-quality',
  'name',
  '-name',
  'requiredLevel',
  '-requiredLevel',
] as const;
export type ItemSort = (typeof ITEM_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const ITEM_SET_SORT_VALUES = ['id', '-id', 'name', '-name', 'ilvl', '-ilvl'] as const;
export type ItemSetSort = (typeof ITEM_SET_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const MOUNT_SORT_VALUES = ['id', '-id', 'name', '-name', 'speed', '-speed'] as const;
export type MountSort = (typeof MOUNT_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const NPC_SORT_VALUES = ['id', '-id', 'level', '-level', 'name', '-name'] as const;
export type NpcSort = (typeof NPC_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const OBJECT_SORT_VALUES = ['id', '-id', 'name', '-name'] as const;
export type ObjectSort = (typeof OBJECT_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const QUEST_SORT_VALUES = ['id', '-id', 'level', '-level', 'name', '-name'] as const;
export type QuestSort = (typeof QUEST_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const SKILL_SORT_VALUES = ['id', '-id', 'name', '-name'] as const;
export type SkillSort = (typeof SKILL_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const SPELL_SORT_VALUES = ['id', '-id', 'level', '-level', 'name', '-name'] as const;
export type SpellSort = (typeof SPELL_SORT_VALUES)[number];

/** `-` 前缀表示降序 */
export const ZONE_SORT_VALUES = ['id', '-id', 'level', '-level', 'name', '-name'] as const;
export type ZoneSort = (typeof ZONE_SORT_VALUES)[number];
