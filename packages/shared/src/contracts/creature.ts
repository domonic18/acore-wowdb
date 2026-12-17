import { z } from 'zod';

import { REACTION_VALUES } from '../constants/game.js';
import { paginationQuerySchema } from './common.js';
import { entityModelSchema } from './model.js';
import { entityPreviewsSchema } from './preview.js';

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
  /** 阵营归属：1 联盟 / 2 部落 / 3 双方；0 中立不作为筛选项 */
  side: optionalInt(1, 3),
  /** 主区域 ID（wowdb_creatures.zone_id） */
  zoneId: optionalInt(1, 65535),
  /** NPC 职能位掩码，任一位命中即匹配（npc_flags & mask <> 0，bit 见 NPC_FLAGS） */
  npcFlags: optionalInt(0, 4294967295),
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
  /** 0 中立 / 1 联盟 / 2 部落 / 3 双方（FactionTemplate.dbc OurMask 推导） */
  side: nonNegative.max(3).default(0),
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
  /** Faction.dbc 名称（部落 / 暴风城 / 无面者 …），无阵营为空 */
  factionNameZh: z.string().default(''),
  /** 对联盟 / 部落玩家的反应（FactionTemplate 掩码推导） */
  reaction: z
    .object({
      alliance: z.enum(REACTION_VALUES).default('neutral'),
      horde: z.enum(REACTION_VALUES).default('neutral'),
    })
    .default({ alliance: 'neutral', horde: 'neutral' }),
});
export type NpcDetailJson = z.infer<typeof npcDetailJsonSchema>;

/** GET /npcs/:id 出参：列表字段 + 解析后的 detail_json + 刷新点所属区域（按刷新点数降序，最多 10 个） */
export const npcDetailSchema = npcSummarySchema.extend({
  detail: npcDetailJsonSchema,
  model: entityModelSchema.nullable().default(null),
  previews: entityPreviewsSchema.default([]),
  spawnZones: z
    .array(
      z.object({
        id: z.number().int().positive(),
        nameZh: z.string().default(''),
        nameEn: z.string().default(''),
      }),
    )
    .max(10)
    .default([]),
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

/** GET /npcs/:id/spawns 出参行：areaX / areaY 为相对所属区域地图的百分比定位（0–100），无投影为 null */
export const npcSpawnSchema = z.object({
  id: z.number().int().positive(),
  guid: nonNegative,
  mapId: nonNegative,
  zoneId: z.number().int().positive().nullable(),
  /** 刷新点所属区域中文名（left join wowdb_zones），无区域为空 */
  zoneNameZh: z.string().default(''),
  /** 区域英文名；enUS AreaTable 回填前仅 WorldMapArea 覆盖到的区域有值 */
  zoneNameEn: z.string().default(''),
  floor: nonNegative,
  /** 相对区域地图的横向 / 纵向百分比（0–100）；任务与刷新点共用同一投影口径 */
  areaX: z.number().min(0).max(100).nullable().default(null),
  areaY: z.number().min(0).max(100).nullable().default(null),
  worldX: z.number(),
  worldY: z.number(),
  worldZ: z.number(),
  respawnSec: nonNegative.nullable(),
  spawnMask: nonNegative,
  phaseMask: nonNegative,
});
export type NpcSpawn = z.infer<typeof npcSpawnSchema>;

/** ItemExtendedCost.dbc 的代价项（荣誉 / 竞技场 / 物品 / 个人评级），全 0 表示仅金币 */
export const extendedCostSchema = z.object({
  id: nonNegative,
  honorPoints: nonNegative,
  arenaPoints: nonNegative,
  reqArenaRating: nonNegative,
  reqItems: z.array(z.object({ itemId: z.number().int().positive(), count: nonNegative })).max(5),
});
export type ExtendedCost = z.infer<typeof extendedCostSchema>;

/** GET /npcs/:id/sells 出参行（npc_vendor ⋈ wowdb_items） */
export const npcSellSchema = extendedCostSchema.extend({
  itemId: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  icon: z.string().default(''),
  quality: z.number().int().min(0).max(7),
  itemLevel: nonNegative,
  /** item_template.BuyPrice 单价（铜） */
  buyPrice: nonNegative,
  /** 0 = 无限库存 */
  maxCount: nonNegative,
  /** 库存恢复周期（秒），0 = 即时 */
  incrTimeSec: nonNegative,
});
export type NpcSell = z.infer<typeof npcSellSchema>;
