import { z } from 'zod';

import { paginationQuerySchema } from './common.js';

/** 列表筛选的整型入参：空串视为未传（URL Query 分享残留 `&type=&` 不得被强转成 0） */
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce.number().int().min(min).max(max).optional(),
  );

/** `z.coerce.boolean()` 会把 "false" 判成 true，查询串必须显式映射 */
const optionalBoolean = z.preprocess((value) => {
  if (value === '' || value === undefined) return undefined;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return value;
}, z.boolean().optional());

/** `-` 前缀表示降序 */
export const NPC_SORT_VALUES = ['id', '-id', 'level', '-level', 'name', '-name'] as const;
export type NpcSort = (typeof NPC_SORT_VALUES)[number];

export const npcListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  type: optionalInt(0, 13),
  rank: optionalInt(0, 5),
  family: optionalInt(0, 255),
  minLevel: optionalInt(1, 255),
  maxLevel: optionalInt(1, 255),
  isBoss: optionalBoolean,
  sort: z.enum(NPC_SORT_VALUES).default('-level'),
});
export type NpcListQuery = z.infer<typeof npcListQuerySchema>;

const nonNegative = z.number().int().min(0);

/**
 * NPC 列表行：仓储层 snake_case 列已映射为 camelCase。
 * typeNameZh / familyNameZh 物理上存于 detail_json（真相源为 CreatureType.dbc / CreatureFamily.dbc），
 * 这里拍平是为了列表与筛选面板不必再解析整段 JSON。
 */
export const npcSummarySchema = z.object({
  id: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  subNameZh: z.string().default(''),
  subNameEn: z.string().default(''),
  icon: z.string().default(''),
  displayId: nonNegative.nullable(),
  minLevel: nonNegative,
  maxLevel: nonNegative,
  rankType: nonNegative,
  creatureType: nonNegative,
  typeNameZh: z.string().default(''),
  familyId: nonNegative,
  familyNameZh: z.string().default(''),
  factionId: nonNegative,
  npcFlags: nonNegative,
  zoneId: z.number().int().positive().nullable(),
  baseCreatureId: z.number().int().positive().nullable(),
  difficultyIds: z.array(z.number().int().positive()).max(3).default([]),
  isBoss: z.boolean(),
  cuFlags: nonNegative,
});
export type NpcSummary = z.infer<typeof npcSummarySchema>;

/** wowdb_creatures.detail_json 的结构：列表筛选 / 排序用不到的展示字段，全部带默认值 */
export const npcDetailJsonSchema = z.object({
  typeNameZh: z.string().default(''),
  familyNameZh: z.string().default(''),
  unitClass: nonNegative.default(0),
  unitFlags: nonNegative.default(0),
  unitFlags2: nonNegative.default(0),
  typeFlags: nonNegative.default(0),
  flagsExtra: nonNegative.default(0),
  lootId: nonNegative.default(0),
  pickpocketLootId: nonNegative.default(0),
  skinLootId: nonNegative.default(0),
  minGold: nonNegative.default(0),
  maxGold: nonNegative.default(0),
  healthModifier: z.number().min(0).default(1),
  manaModifier: z.number().min(0).default(1),
  armorModifier: z.number().min(0).default(1),
  damageModifier: z.number().min(0).default(1),
  baseAttackTime: nonNegative.default(0),
  rangeAttackTime: nonNegative.default(0),
  speedWalk: z.number().min(0).default(1),
  speedRun: z.number().min(0).default(1),
});
export type NpcDetailJson = z.infer<typeof npcDetailJsonSchema>;

/** GET /npcs/:id 出参：列表字段 + 解析后的 detail_json */
export const npcDetailSchema = npcSummarySchema.extend({
  detail: npcDetailJsonSchema,
});
export type NpcDetail = z.infer<typeof npcDetailSchema>;

/** GET /npcs/:id/drops 出参行（wowdb_loot_index join wowdb_items） */
export const npcDropSchema = z.object({
  itemId: z.number().int().positive(),
  nameZh: z.string().min(1),
  icon: z.string().default(''),
  quality: z.number().int().min(0).max(7),
  itemLevel: nonNegative,
  dropChance: z.number().min(0).max(100),
  minCount: nonNegative,
  maxCount: nonNegative,
  lootMode: nonNegative,
  isQuestRequired: z.boolean(),
  referenceChain: z.string().nullable(),
  conditionDesc: z.string().nullable(),
});
export type NpcDrop = z.infer<typeof npcDropSchema>;

/** GET /npcs/:id/spawns 出参行；area_x / area_y 坐标投影与 floor 楼层为后续迭代，本轮恒为 null / 0 */
export const npcSpawnSchema = z.object({
  id: z.number().int().positive(),
  guid: nonNegative,
  mapId: nonNegative,
  zoneId: z.number().int().positive().nullable(),
  floor: nonNegative,
  worldX: z.number(),
  worldY: z.number(),
  worldZ: z.number(),
  respawnSec: nonNegative.nullable(),
  spawnMask: nonNegative,
  phaseMask: nonNegative,
});
export type NpcSpawn = z.infer<typeof npcSpawnSchema>;
