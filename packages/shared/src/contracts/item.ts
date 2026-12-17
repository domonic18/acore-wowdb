import { z } from 'zod';

import { ITEM_SIDES, SOURCE_TYPES } from '../constants/game.js';
import { optionalInt, optionalIntCsv, paginationQuerySchema } from './common.js';
import { entityModelSchema } from './model.js';
import { entityPreviewsSchema } from './preview.js';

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

export const itemListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  class: optionalInt(0, 16),
  /** 物品子类，支持 CSV 多选（武器单手 / 双手 / 远程分组） */
  subclass: optionalIntCsv(0, 31, 16),
  /** 雕文类型：1 大型 / 2 小型（经 wowdb_glyphs.glyph_type = glyphType - 1 过滤） */
  glyphType: optionalInt(1, 2),
  quality: optionalIntCsv(0, 7, 8),
  minIlvl: optionalInt(0, 999),
  maxIlvl: optionalInt(0, 999),
  slot: optionalIntCsv(0, 28, 29),
  bonding: optionalInt(0, 5),
  minReqLevel: optionalInt(0, 80),
  maxReqLevel: optionalInt(0, 80),
  side: z.enum(ITEM_SIDES).optional(),
  sort: z.enum(ITEM_SORT_VALUES).default('-ilvl'),
});
export type ItemListQuery = z.infer<typeof itemListQuerySchema>;

const nonNegative = z.number().int().min(0);
const statInt = z.number().int();

/** 高频属性物化列（wowdb_items.stat_*），值为 0 表示无该属性，少数诅咒/趣味装可为负 */
export const itemStatBonusSchema = z.object({
  str: statInt,
  agi: statInt,
  sta: statInt,
  int: statInt,
  spi: statInt,
  sp: statInt,
  ap: statInt,
  crit: statInt,
  haste: statInt,
  hit: statInt,
  arp: statInt,
  resil: statInt,
});
export type ItemStatBonus = z.infer<typeof itemStatBonusSchema>;

/** 物品列表行：仓储层 snake_case 列已映射为 camelCase */
export const itemSummarySchema = z.object({
  id: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  descriptionZh: z.string().default(''),
  icon: z.string().default(''),
  displayId: nonNegative,
  quality: z.number().int().min(0).max(7),
  itemClass: nonNegative,
  itemSubclass: nonNegative,
  inventoryType: nonNegative,
  itemLevel: nonNegative,
  requiredLevel: nonNegative,
  bonding: nonNegative,
  /** -1 表示不限职业 / 种族 */
  allowableClassMask: z.number().int().min(-1),
  allowableRaceMask: z.number().int().min(-1),
  itemSetId: z.number().int().positive().nullable(),
  sourceMask: nonNegative,
  armor: nonNegative,
  /** 非武器为 null */
  dps: z.number().min(0).nullable(),
  delay: nonNegative,
  stats: itemStatBonusSchema,
  cuFlags: nonNegative,
});
export type ItemSummary = z.infer<typeof itemSummarySchema>;

export const itemWeaponDamageSchema = z.object({
  min: z.number().min(0),
  max: z.number().min(0),
  /** DAMAGE_TYPE_NAMES_ZH 键（0 物理 … 6 奥术） */
  type: nonNegative.max(6),
});
export type ItemWeaponDamage = z.infer<typeof itemWeaponDamageSchema>;

/** item_template.spellid_1–5 槽位 */
export const itemSpellSlotSchema = z.object({
  id: nonNegative,
  trigger: nonNegative.max(6),
  charges: z.number().int(),
  ppmRate: z.number(),
  cooldown: z.number().int(),
  category: nonNegative,
  categoryCooldown: z.number().int(),
});
export type ItemSpellSlot = z.infer<typeof itemSpellSlotSchema>;

export const itemSocketSchema = z.object({
  /** SocketColor 位掩码：1 多彩 / 2 红 / 4 黄 / 8 蓝 */
  color: nonNegative,
  content: nonNegative,
});
export type ItemSocket = z.infer<typeof itemSocketSchema>;

export const itemStatSchema = z.object({
  /** ItemModType（STAT_TYPE_NAMES_ZH 键） */
  type: nonNegative.max(255),
  value: z.number().int(),
});
export type ItemStat = z.infer<typeof itemStatSchema>;

/**
 * wowdb_items.detail_json 的结构：列表筛选 / 排序用不到的展示字段。
 * 全部带默认值，后续新增键时旧行仍可解析。
 */
export const itemDetailJsonSchema = z.object({
  buyPrice: nonNegative.default(0),
  buyCount: nonNegative.default(1),
  sellPrice: nonNegative.default(0),
  stackable: nonNegative.default(1),
  maxCount: z.number().int().min(-1).default(0),
  containerSlots: nonNegative.default(0),
  flags: nonNegative.default(0),
  flagsExtra: nonNegative.default(0),
  material: z.number().int().min(-1).default(0),
  maxDurability: nonNegative.default(0),
  durationMs: nonNegative.default(0),
  requiredSkillId: nonNegative.default(0),
  requiredSkillRank: nonNegative.default(0),
  requiredSpellId: nonNegative.default(0),
  requiredHonorRank: nonNegative.default(0),
  requiredReputationFaction: nonNegative.default(0),
  requiredReputationRank: z.number().int().min(-1).default(0),
  requiredDisenchantSkill: z.number().int().min(-1).default(-1),
  disenchantId: nonNegative.default(0),
  lockId: nonNegative.default(0),
  startQuestId: nonNegative.default(0),
  itemLimitCategoryId: nonNegative.default(0),
  holidayId: nonNegative.default(0),
  randomPropertyId: z.number().int().min(-1).default(0),
  randomSuffixId: nonNegative.default(0),
  gemPropertiesId: nonNegative.default(0),
  socketBonusSpellId: nonNegative.default(0),
  sockets: z.array(itemSocketSchema).max(3).default([]),
  spells: z.array(itemSpellSlotSchema).max(5).default([]),
  /** 原始属性列表（含未物化成列的类型），仅存 value ≠ 0 的槽位 */
  statList: z.array(itemStatSchema).max(10).default([]),
  weapon: z
    .object({
      damages: z.array(itemWeaponDamageSchema).max(5),
      delay: nonNegative,
    })
    .nullable()
    .default(null),
  resistances: z
    .object({
      holy: nonNegative,
      fire: nonNegative,
      frost: nonNegative,
      nature: nonNegative,
      shadow: nonNegative,
      arcane: nonNegative,
    })
    .nullable()
    .default(null),
});
export type ItemDetailJson = z.infer<typeof itemDetailJsonSchema>;

/** GET /items/:id 出参：列表字段 + 英文描述 + 解析后的 detail_json */
export const itemDetailSchema = itemSummarySchema.extend({
  descriptionEn: z.string().default(''),
  detail: itemDetailJsonSchema,
  model: entityModelSchema.nullable().default(null),
  previews: entityPreviewsSchema.default([]),
});
export type ItemDetail = z.infer<typeof itemDetailSchema>;

/** wowdb_item_sources.extra_json：来源引用实体的展示快照（本轮 wowdb_creatures 未同步，先冗余名称） */
export const itemSourceExtraSchema = z.object({
  refNameZh: z.string().default(''),
  refNameEn: z.string().default(''),
  refLevel: nonNegative.default(0),
});
export type ItemSourceExtra = z.infer<typeof itemSourceExtraSchema>;

const itemSourceBaseSchema = z.object({
  sourceType: z.enum(SOURCE_TYPES),
  /** 引用实体类型：creature / gameobject / quest / spell … */
  refType: z.string().min(1),
  refId: z.number().int().positive(),
  difficultyTag: z.string(),
  zoneId: z.number().int().positive().nullable(),
  /** 百分比 0–100；非掉落来源为 null */
  dropChance: z.number().min(0).max(100).nullable(),
});

/** GET /items/:id/sources 出参行（extra_json 已拍平） */
export const itemSourceSchema = itemSourceBaseSchema.extend(itemSourceExtraSchema.shape);
export type ItemSource = z.infer<typeof itemSourceSchema>;

/** GET /items/:id/vendors 出参行（出售该物品的商人，wowdb_vendors ⋈ wowdb_creatures） */
export const itemVendorSchema = z.object({
  creatureId: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  subNameZh: z.string().default(''),
  zoneId: z.number().int().positive().nullable(),
  zoneNameZh: z.string().default(''),
  zoneNameEn: z.string().default(''),
  honorPoints: nonNegative,
  arenaPoints: nonNegative,
  reqArenaRating: nonNegative,
  reqItems: z.array(z.object({ itemId: z.number().int().positive(), count: nonNegative })).max(5),
  maxCount: nonNegative,
  incrTimeSec: nonNegative,
  buyPrice: nonNegative,
});
export type ItemVendor = z.infer<typeof itemVendorSchema>;

/** GET /items/:id/contained-in 出参行：包含该物品的容器（item_loot_template，锁盒 / 包裹） */
export const itemContainedInSchema = z.object({
  itemId: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  icon: z.string().default(''),
  quality: z.number().int().min(0).max(7),
  itemLevel: nonNegative,
  dropChance: z.number().min(0).max(100),
  minCount: nonNegative,
  maxCount: nonNegative,
});
export type ItemContainedIn = z.infer<typeof itemContainedInSchema>;
