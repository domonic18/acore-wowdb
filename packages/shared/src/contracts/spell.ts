import { z } from 'zod';

import { ITEM_SIDES } from '../constants/game.js';
import { MOUNT_SOURCE_TYPES, MOUNT_TYPES } from '../constants/spell.js';
import { optionalInt, optionalIntCsv, paginationQuerySchema } from './common.js';
import { entityPreviewsSchema } from './preview.js';

const nonNegative = z.number().int().min(0);
/** DBC 的 float 列（半径 / 距离）存在 0.5 / 3.5 这类小数，不强求整数 */
const nonNegativeNumber = z.number().min(0);
const positive = z.number().int().positive();
const categoryType = z.number().int().min(0).max(9);

// ------------------------------------------------------------
// 法术列表
// ------------------------------------------------------------

/** `-` 前缀表示降序 */
export const SPELL_SORT_VALUES = ['id', '-id', 'level', '-level', 'name', '-name'] as const;
export type SpellSort = (typeof SPELL_SORT_VALUES)[number];

export const spellListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** 学派位掩码，任一位命中即匹配 */
  school: optionalInt(1, 127),
  /** 职业位掩码多选（1 战士 … 1024 德鲁伊），按 class_mask 位与匹配 */
  class: optionalIntCsv(1, 2047, 10),
  category: optionalInt(0, 9),
  /** SpellMechanic.dbc ID */
  mechanic: optionalInt(1, 255),
  /** SpellDispelType.dbc ID */
  dispel: optionalInt(1, 255),
  /** 法术等级区间（SpellLevel，超 80 级的封顶为 80；0 为无等级） */
  minLevel: optionalInt(0, 80),
  maxLevel: optionalInt(0, 80),
  /** 所属 SkillLine，支持 CSV 多选（种族特长等跨多条技能线） */
  skillLineId: optionalIntCsv(1, 65535, 40),
  /** 雕文类型：1 大型 / 2 小型（经 wowdb_glyphs.glyph_type 过滤，class 作用于雕文职业掩码） */
  glyphType: optionalInt(1, 2),
  sort: z.enum(SPELL_SORT_VALUES).default('id'),
});
export type SpellListQuery = z.infer<typeof spellListQuerySchema>;

/** 法术列表行：仓储层 snake_case 列已映射为 camelCase */
export const spellSummarySchema = z.object({
  id: positive,
  nameZh: z.string(),
  nameEn: z.string().default(''),
  rankZh: z.string().default(''),
  icon: z.string().default(''),
  categoryType,
  schoolMask: nonNegative.max(127),
  mechanic: nonNegative,
  dispelType: nonNegative,
  spellLevel: nonNegative.max(80),
  /** 0 不限职业；否则为 PLAYER_CLASS_MASK_NAMES_* 的位掩码 */
  classMask: nonNegative.max(2047),
  skillLineId: nonNegative,
  castTimeMs: nonNegative,
  cooldownMs: nonNegative,
  durationMs: nonNegative,
  isMount: z.boolean(),
  /** 训练师收费（铜，取最低价）；非训练师法术为 null */
  trainingCost: nonNegative.nullable(),
  cuFlags: nonNegative,
});
export type SpellSummary = z.infer<typeof spellSummarySchema>;

/** 关联列表用的轻量法术引用 */
export const spellRefSchema = z.object({
  id: positive,
  nameZh: z.string(),
  nameEn: z.string().default(''),
  rankZh: z.string().default(''),
  icon: z.string().default(''),
  categoryType,
  schoolMask: nonNegative,
  spellLevel: nonNegative,
});
export type SpellRef = z.infer<typeof spellRefSchema>;

// ------------------------------------------------------------
// wowdb_spells.detail_json
// ------------------------------------------------------------

/** 效果槽位原值 + 80 级封顶折算；关联实体名（物品 / 生物 / 触发法术）由接口层联表补齐 */
export const spellEffectJsonSchema = z.object({
  /** 槽位序号 1–3 */
  index: z.number().int().min(1).max(3),
  /** Spell.dbc Effect 枚举（SPELL_EFFECT_NAMES_* 下标） */
  effect: nonNegative.max(255),
  /** Aura 枚举，非光环效果为 0（本服最大 316） */
  aura: nonNegative.max(511),
  /** 效果机制（SpellMechanic.dbc），0 继承法术机制 */
  mechanic: nonNegative,
  /** 满级折算区间（按 MaxLevel 封顶叠加成长） */
  min: z.number(),
  max: z.number(),
  /** 基础区间（Base + DieSides 展开） */
  baseMin: z.number(),
  baseMax: z.number(),
  /** 每级成长（RPPL） */
  perLevel: z.number(),
  /** 持续伤害跳数（持续 / 周期），无周期为 0 */
  ticks: nonNegative,
  radiusYards: nonNegativeNumber,
  auraPeriodMs: nonNegative,
  /** EffectAmplitude 原值（DBC 里正负与单位不统一，仅备查） */
  amplitude: z.number(),
  chainTargets: nonNegative,
  /** 产出物品（CREATE_ITEM）/ 附魔目标物 */
  itemId: nonNegative,
  /** 召唤生物 / 坐骑生物（SUMMON、MOD_MOUNTED 的 MiscValue） */
  creatureId: nonNegative,
  miscValue: z.number().int(),
  miscValueB: z.number().int(),
  triggerSpellId: nonNegative,
  pointsPerCombo: z.number(),
  bonusCoefficient: z.number(),
});
export type SpellEffectJson = z.infer<typeof spellEffectJsonSchema>;

export const spellDetailJsonSchema = z.object({
  powerType: z.number().int().min(-2).max(6).default(0),
  powerCost: nonNegative.default(0),
  powerCostPct: nonNegative.default(0),
  powerCostPerLevel: nonNegative.default(0),
  powerPerSecond: nonNegative.default(0),
  range: z
    .object({
      minHostile: nonNegativeNumber,
      maxHostile: nonNegativeNumber,
      maxFriend: nonNegativeNumber,
      /** SpellRange Flags：1 近战范围，2 远程 */
      flags: nonNegative,
      nameZh: z.string().default(''),
    })
    .nullable()
    .default(null),
  /** Attributes 0–7 原值（展示端谓词由同步器算好，这里只留原值备查） */
  attributes: z.array(nonNegative).max(8).default([]),
  gcdMs: nonNegative.default(0),
  gcdCategory: z.number().int().default(0),
  recoveryTimeMs: nonNegative.default(0),
  categoryRecoveryTimeMs: nonNegative.default(0),
  baseLevel: nonNegative.default(0),
  maxLevel: nonNegative.default(0),
  maxTargets: z.number().int().default(0),
  maxTargetLevel: nonNegative.default(0),
  stackAmount: nonNegative.default(0),
  procChance: z.number().int().default(0),
  procCharges: z.number().int().default(0),
  /** 装备限制：item_class -1 不限 */
  equippedItemClass: z.number().int().default(-1),
  equippedSubClassMask: nonNegative.default(0),
  equippedInvTypeMask: nonNegative.default(0),
  /** 施法材料（名字由接口层联表补齐） */
  reagents: z
    .array(z.object({ itemId: nonNegative, count: nonNegative }))
    .max(8)
    .default([]),
  /** 工具（图腾 / 魔杖等 Totem1–2） */
  toolItemIds: z.array(nonNegative).max(2).default([]),
  /** 展示谓词：被动 / 引导 / 需要弹药 / 替换普通攻击 / 隐藏距离 / 隐藏冷却 */
  passive: z.boolean().default(false),
  channeled: z.boolean().default(false),
  requiresAmmo: z.boolean().default(false),
  replacesAutoHit: z.boolean().default(false),
  hidesRange: z.boolean().default(false),
  hidesCooldown: z.boolean().default(false),
  /** 天赋所属（SpellTalent.dbc），非天赋为 null */
  talent: z
    .object({
      tabId: nonNegative,
      tier: nonNegative.max(20),
      column: nonNegative.max(10),
      maxRank: nonNegative.max(10),
    })
    .nullable()
    .default(null),
  effects: z.array(spellEffectJsonSchema).max(3).default([]),
});
export type SpellDetailJson = z.infer<typeof spellDetailJsonSchema>;

// ------------------------------------------------------------
// 法术详情 / 关联 / 训练师
// ------------------------------------------------------------

/** 法术页关联物品：物品引用 + 法术槽触发类型 */
export const spellItemRefSchema = z.object({
  id: positive,
  nameZh: z.string(),
  nameEn: z.string().default(''),
  icon: z.string().default(''),
  quality: z.number().int().min(-1).max(7),
  /** item_template.spelltrigger_N：0 使用 / 1 装备 / 2 命中触发 / 6 学习法术 */
  trigger: nonNegative.max(6),
});
export type SpellItemRef = z.infer<typeof spellItemRefSchema>;

/** 法术页关联 NPC（施放者 / 训练师） */
export const spellNpcRefSchema = z.object({
  id: positive,
  nameZh: z.string(),
  nameEn: z.string().default(''),
  subNameZh: z.string().default(''),
  minLevel: nonNegative,
  maxLevel: nonNegative,
  rankType: nonNegative.max(4),
});
export type SpellNpcRef = z.infer<typeof spellNpcRefSchema>;

/** 效果行：detail_json 原值 + 联表补齐的物品 / 生物 / 触发法术 */
export const spellEffectSchema = spellEffectJsonSchema.extend({
  item: z
    .object({
      id: positive,
      nameZh: z.string(),
      nameEn: z.string().default(''),
      icon: z.string().default(''),
      quality: z.number().int().min(-1).max(7),
    })
    .nullable(),
  creature: z
    .object({ id: positive, nameZh: z.string(), nameEn: z.string().default('') })
    .nullable(),
  triggerSpell: spellRefSchema.nullable(),
});
export type SpellEffect = z.infer<typeof spellEffectSchema>;

/** GET /spells/:id 出参：列表字段 + 文本 + detail_json（效果已联表） */
export const spellDetailSchema = spellSummarySchema.extend({
  descriptionRawZh: z.string().default(''),
  /** AoWoW parseText 口径按满级折算后的描述 */
  descriptionParsedZh: z.string().default(''),
  auraParsedZh: z.string().default(''),
  detail: spellDetailJsonSchema,
  previews: entityPreviewsSchema.default([]),
  effects: z.array(spellEffectSchema).max(3),
  reagents: z.array(
    z.object({
      itemId: positive,
      count: nonNegative,
      nameZh: z.string(),
      nameEn: z.string().default(''),
      icon: z.string().default(''),
      quality: z.number().int().min(-1).max(7).default(-1),
    }),
  ),
});
export type SpellDetail = z.infer<typeof spellDetailSchema>;

/** 教授该法术的训练师 NPC（wowdb_trainers ⋈ wowdb_creatures） */
export const trainerNpcSchema = spellNpcRefSchema.extend({
  /** AC trainer.Type：0 职业 / 1 坐骑 / 2 专业 / 3 宠物 */
  trainerType: nonNegative.max(3),
  cost: nonNegative,
  reqSkillId: nonNegative,
  reqSkillValue: nonNegative,
  reqLevel: nonNegative,
  /** 学习前须已掌握的法术（trainer_spell.ReqAbility1-3） */
  reqAbilities: z.array(positive).max(3),
});
export type TrainerNpc = z.infer<typeof trainerNpcSchema>;

/** GET /spells/:id/related 出参：全部反链（每类有上限，派生库中不存在的实体不出现） */
export const spellRelatedSchema = z.object({
  /** 由物品施放（使用 / 装备 / 命中触发） */
  triggeredByItems: z.array(spellItemRefSchema).max(100),
  /** 由物品教会（配方书 / 缰绳 / 宠物笼） */
  taughtByItems: z.array(spellItemRefSchema).max(20),
  /** 教学法术（teach：效果 LearnSpell / LearnPetSpell 的施放者） */
  taughtBySpells: z.array(spellRefSchema).max(20),
  /** 本法术教学的法术 */
  teaches: z.array(spellRefSchema).max(10),
  /** 本法术效果触发的法术 */
  triggers: z.array(spellRefSchema).max(10),
  /** 效果触发本法术的法术 */
  triggeredBy: z.array(spellRefSchema).max(50),
  /** 施放本法术的 NPC（creature_template_spell） */
  castByNpcs: z.array(spellNpcRefSchema).max(100),
  taughtByTrainers: z.array(trainerNpcSchema).max(50),
  /** 所属天赋（talent 关系；talentId 为 SpellTalent.dbc ID） */
  talent: z
    .object({
      talentId: nonNegative,
      nameZh: z.string(),
      nameEn: z.string().default(''),
      tabId: nonNegative,
      tabNameZh: z.string().default(''),
      tabNameEn: z.string().default(''),
      tier: nonNegative.max(20),
      column: nonNegative.max(10),
      maxRank: nonNegative.max(10),
    })
    .nullable(),
});
export type SpellRelated = z.infer<typeof spellRelatedSchema>;

/** 训练师页的法术行 */
export const trainerSpellSchema = spellRefSchema.extend({
  skillLineId: nonNegative,
  /** 训练师收费（铜） */
  cost: nonNegative,
  reqSkillId: nonNegative,
  reqSkillValue: nonNegative,
  reqLevel: nonNegative,
  reqAbilities: z.array(positive).max(3),
});
export type TrainerSpell = z.infer<typeof trainerSpellSchema>;

/** GET /npcs/:id/trains 出参（非训练师 NPC 为 trainerType null + 空列表） */
export const npcTrainsSchema = z.object({
  trainerType: nonNegative.max(3).nullable(),
  /** trainer.Requirement：职业训练师 = 职业 ID（1 战士 … 11 死亡骑士），其余 0 */
  requirement: nonNegative,
  greetingZh: z.string(),
  spells: z.array(trainerSpellSchema).max(400),
});
export type NpcTrains = z.infer<typeof npcTrainsSchema>;

// ------------------------------------------------------------
// 配方
// ------------------------------------------------------------

export const recipeRefSchema = spellRefSchema.extend({
  skillLineId: nonNegative,
  skillLineNameZh: z.string().default(''),
  skillLineNameEn: z.string().default(''),
  reqSkillValue: nonNegative,
  productItemId: positive,
  productCount: nonNegative,
  /** 客户端配色门槛：技能 < yellow 橙、< green 黄、< gray 绿，此后灰 */
  orangeLevel: nonNegative,
  yellowLevel: nonNegative,
  greenLevel: nonNegative,
  grayLevel: nonNegative,
});
export type RecipeRef = z.infer<typeof recipeRefSchema>;

export const recipeReagentSchema = z.object({
  itemId: positive,
  nameZh: z.string(),
  nameEn: z.string().default(''),
  icon: z.string().default(''),
  quality: z.number().int().min(-1).max(7).default(-1),
  count: nonNegative,
});
export type RecipeReagent = z.infer<typeof recipeReagentSchema>;

export const recipeSchema = recipeRefSchema.extend({
  reagents: z.array(recipeReagentSchema).max(8),
});
export type Recipe = z.infer<typeof recipeSchema>;

/** GET /items/:id/recipes 出参：可制作该物品的配方 / 把该物品作为材料的配方 */
export const itemRecipesSchema = z.object({
  craftedBy: z.array(recipeSchema).max(20),
  reagentFor: z.array(recipeRefSchema).max(100),
});
export type ItemRecipes = z.infer<typeof itemRecipesSchema>;

// ------------------------------------------------------------
// 物品法术槽
// ------------------------------------------------------------

/** GET /items/:id/spells 出参：物品法术槽施放的法术与教会法术（派生库无该法术时为 null） */
export const itemSpellsSchema = z.object({
  casts: z.array(
    z.object({
      /** item_template.spelltrigger_N */
      trigger: nonNegative.max(6),
      spell: spellRefSchema.nullable(),
    }),
  ),
  teaches: z.array(spellRefSchema).max(5),
});
export type ItemSpells = z.infer<typeof itemSpellsSchema>;

// ------------------------------------------------------------
// 坐骑
// ------------------------------------------------------------

/** `-` 前缀表示降序 */
export const MOUNT_SORT_VALUES = ['id', '-id', 'name', '-name', 'speed', '-speed'] as const;
export type MountSort = (typeof MOUNT_SORT_VALUES)[number];

export const mountListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  mountType: z.enum(MOUNT_TYPES).optional(),
  /** 来源分组（映射 source_mask 位，任一位命中即匹配） */
  sourceType: z.enum(MOUNT_SOURCE_TYPES).optional(),
  /** 按缰绳物品的 allowable_race_mask 推导 */
  side: z.enum(ITEM_SIDES).optional(),
  sort: z.enum(MOUNT_SORT_VALUES).default('id'),
});
export type MountListQuery = z.infer<typeof mountListQuerySchema>;

/** GET /mounts 出参行（wowdb_mounts ⋈ wowdb_items ⋈ wowdb_creatures） */
export const mountSummarySchema = z.object({
  spellId: positive,
  nameZh: z.string(),
  nameEn: z.string().default(''),
  icon: z.string().default(''),
  mountType: z.enum(MOUNT_TYPES),
  speedGround: nonNegative,
  speedFlying: nonNegative,
  /** SOURCE_MASK 位掩码 */
  sourceMask: nonNegative,
  side: z.enum(ITEM_SIDES),
  itemId: positive.nullable(),
  itemNameZh: z.string().default(''),
  itemNameEn: z.string().default(''),
  itemQuality: z.number().int().min(-1).max(7).default(-1),
  creatureId: positive.nullable(),
  creatureNameZh: z.string().default(''),
  cuFlags: nonNegative,
});
export type MountSummary = z.infer<typeof mountSummarySchema>;
