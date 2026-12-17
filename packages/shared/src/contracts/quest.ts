import { z } from 'zod';

import { optionalInt, paginationQuerySchema } from './common.js';

const nonNegative = z.number().int().min(0);

/** `-` 前缀表示降序 */
export const QUEST_SORT_VALUES = ['id', '-id', 'level', '-level', 'name', '-name'] as const;
export type QuestSort = (typeof QUEST_SORT_VALUES)[number];

export const questListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** QuestSort.dbc 分类 ID（zone_or_sort 存其相反数），如 1 史诗 / 82 世界事件 */
  category: optionalInt(1, 32767),
  /** 根区域 ID（含子区域的任务一并计入） */
  zoneId: optionalInt(1, 65535),
  /** 1 联盟 / 2 部落 / 3 双方 */
  side: optionalInt(1, 3),
  /** 任务等级区间（QuestLevel，-1 动态等级按 0 存） */
  minQuestLevel: optionalInt(0, 80),
  maxQuestLevel: optionalInt(0, 80),
  /** QuestInfo.dbc 类型 ID（1 组队 / 62 团队 / 81 地下城 …） */
  type: optionalInt(1, 255),
  /** QuestInfo 类型名关键字（匹配 detail_json.typeNameZh / typeNameEn，供 MCP 文本型 questType 过滤） */
  typeName: z.string().trim().max(30).optional(),
  /** 身为起始 NPC 的任务（wowdb_quest_relations relation_type='starter_npc'） */
  starterNpcId: optionalInt(1, 999999),
  /** 奖励或可选奖励含该物品的任务（reward_item / reward_choice_item） */
  rewardItemId: optionalInt(1, 999999),
  sort: z.enum(QUEST_SORT_VALUES).default('id'),
});
export type QuestListQuery = z.infer<typeof questListQuerySchema>;

export const questSideSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type QuestSide = z.infer<typeof questSideSchema>;

/** 任务列表行：仓储层 snake_case 列已映射为 camelCase */
export const questSummarySchema = z.object({
  id: z.number().int().positive(),
  titleZh: z.string().min(1),
  titleEn: z.string().default(''),
  /** ≥0 为 AreaTable 区域 ID，<0 为 QuestSort 分类（取负） */
  zoneOrSort: z.number().int(),
  /** 根区域 ID（区域排序时沿 parent_zone_id 上溯）；分类排序或区域未知为 null */
  zoneId: z.number().int().positive().nullable(),
  zoneNameZh: z.string().default(''),
  zoneNameEn: z.string().default(''),
  /** 分类名（QuestSort.dbc）；区域排序为空串 */
  sortNameZh: z.string().default(''),
  /** QuestLevel；-1（随玩家等级）按 0 存，超过玩家上限的按 80 存 */
  questLevel: nonNegative.max(80),
  /** MinLevel；经典时期停用的声望任务为 200 / 255（> 80 即永远不可接，带 EXCLUDE_FOR_LISTVIEW） */
  minLevel: nonNegative.max(255),
  /** QuestInfo.dbc ID，0 为普通 */
  questType: nonNegative.max(255),
  typeNameZh: z.string().default(''),
  side: questSideSchema,
  isDaily: z.boolean(),
  isWeekly: z.boolean(),
  isRepeatable: z.boolean(),
  /** >0 组内只能完成一个；<0 组内须全部完成；0 无 */
  exclusiveGroup: z.number().int(),
  /** 任务等级下的经验奖励（QuestXP.dbc 口径），0 为无 */
  rewardXp: nonNegative,
  /** 按难度表覆盖后的金钱奖励（铜）；需上交金钱的为 0 */
  rewardMoney: nonNegative,
  rewardItemCount: nonNegative.max(4),
  choiceItemCount: nonNegative.max(6),
});
export type QuestSummary = z.infer<typeof questSummarySchema>;

/** 系列侧栏 / 反链用的轻量任务引用 */
export const questRefSchema = z.object({
  id: z.number().int().positive(),
  titleZh: z.string().min(1),
  titleEn: z.string().default(''),
  questLevel: nonNegative.max(80),
  minLevel: nonNegative.max(255),
  side: questSideSchema,
  isDaily: z.boolean(),
  isRepeatable: z.boolean(),
});
export type QuestRef = z.infer<typeof questRefSchema>;

/**
 * 前置 / 后续的关联口径：rewarded = 须已完成并交任务；active = 须处于进行中（PrevQuestID < 0）；
 * breadcrumb = 引导任务（BreadcrumbForQuestId，不接也能做后续，仅作系列提示）
 */
export const questSeriesRefSchema = questRefSchema.extend({
  requirement: z.enum(['rewarded', 'active', 'breadcrumb']),
});
export type QuestSeriesRef = z.infer<typeof questSeriesRefSchema>;

export const questNpcRefSchema = z.object({
  entityType: z.literal('npc'),
  id: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  subNameZh: z.string().default(''),
  minLevel: nonNegative,
  maxLevel: nonNegative,
  rankType: nonNegative.max(4),
});
export const questObjectRefSchema = z.object({
  entityType: z.literal('object'),
  id: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  objectType: nonNegative.max(35),
});
export const questItemRefSchema = z.object({
  entityType: z.literal('item'),
  id: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  quality: z.number().int().min(-1).max(7),
  icon: z.string().default(''),
});
export type QuestNpcRef = z.infer<typeof questNpcRefSchema>;
export type QuestObjectRef = z.infer<typeof questObjectRefSchema>;
export type QuestItemRef = z.infer<typeof questItemRefSchema>;

/** 任务关联实体（发布 / 交付 NPC 与物体、目标、奖励物品） */
export const questRelatedRefSchema = z.discriminatedUnion('entityType', [
  questNpcRefSchema,
  questObjectRefSchema,
  questItemRefSchema,
]);
export type QuestRelatedRef = z.infer<typeof questRelatedRefSchema>;

export const questItemRewardSchema = questItemRefSchema.extend({ count: nonNegative });
export type QuestItemReward = z.infer<typeof questItemRewardSchema>;

// ------------------------------------------------------------
// wowdb_quests.detail_json
// ------------------------------------------------------------

export const questObjectiveTypeSchema = z.enum(['npc', 'object', 'item', 'player']);
export type QuestObjectiveType = z.infer<typeof questObjectiveTypeSchema>;

/** 目标原值（RequiredNpcOrGo / RequiredItemId / RequiredPlayerKills），名字由接口层联表补齐 */
export const questObjectiveJsonSchema = z.object({
  type: questObjectiveTypeSchema,
  /** player 类型恒为 0 */
  id: nonNegative,
  count: nonNegative,
  /** ObjectiveText（仅 npc / object 槽位有） */
  textZh: z.string().default(''),
  textEn: z.string().default(''),
});
export type QuestObjectiveJson = z.infer<typeof questObjectiveJsonSchema>;

/** 任务详情接口的目标行：原值 + 关联实体（派生库里不存在时为 null） */
export const questObjectiveSchema = questObjectiveJsonSchema.extend({
  ref: questRelatedRefSchema.nullable(),
});
export type QuestObjective = z.infer<typeof questObjectiveSchema>;

/** 六段任务文本（未解析 $B / $N 等客户端变量，由展示端 renderQuestText 处理） */
export const questTextSchema = z.object({
  /** LogDescription：任务目标 */
  objectives: z.string().default(''),
  /** QuestDescription：任务描述 */
  details: z.string().default(''),
  /** quest_offer_reward.RewardText：完成任务 */
  offerReward: z.string().default(''),
  /** quest_request_items.CompletionText：任务进度 */
  requestItems: z.string().default(''),
  /** QuestCompletionLog：完成 */
  completed: z.string().default(''),
  /** AreaDescription：区域描述 */
  areaDescription: z.string().default(''),
});
export type QuestText = z.infer<typeof questTextSchema>;

export const questRequirementsJsonSchema = z.object({
  maxLevel: nonNegative.max(80).default(0),
  /** addon.AllowableClasses 位掩码，0 不限 */
  allowableClasses: nonNegative.default(0),
  /** AllowableRaces 位掩码，0 / -1 不限 */
  allowableRaces: nonNegative.default(0),
  requiredSkillId: nonNegative.default(0),
  requiredSkillPoints: nonNegative.default(0),
  requiredMinRepFaction: nonNegative.default(0),
  requiredMinRepValue: z.number().int().default(0),
  requiredMaxRepFaction: nonNegative.default(0),
  requiredMaxRepValue: z.number().int().default(0),
  /** 击杀对立阵营玩家数 */
  requiredPlayerKills: nonNegative.default(0),
  /** 限时（秒），0 不限 */
  timeAllowedSec: nonNegative.default(0),
  suggestedPlayers: nonNegative.default(0),
  sourceSpellId: nonNegative.default(0),
  /** 开始任务时给予的物品（StartItem + addon.ProvidedItemCount） */
  startItem: z.object({ id: nonNegative, count: nonNegative }).nullable().default(null),
  /** 需上交的金钱（铜），RewardMoney < 0 时为其绝对值 */
  requiredMoney: nonNegative.default(0),
  /** 任务日志里显示的声望要求（RequiredFactionId / Value 1–2） */
  repObjectives: z
    .array(z.object({ factionId: nonNegative, value: z.number().int() }))
    .max(2)
    .default([]),
});
export type QuestRequirementsJson = z.infer<typeof questRequirementsJsonSchema>;

/** 非物品奖励原值 */
export const questRewardsJsonSchema = z.object({
  /** 原始 RewardMoney（负数 = 需上交） */
  moneyBase: z.number().int(),
  /** RewardMoneyDifficulty：非 0 时按 quest_money_reward 表覆盖 */
  moneyDifficulty: nonNegative.max(9),
  /** 任务等级下的金钱（铜）；需上交金钱的为 0 */
  moneyAtQuestLevel: nonNegative,
  /** 按难度表覆盖时各级金钱的最小 / 最大值；不覆盖时与 moneyAtQuestLevel 相等 */
  moneyMin: nonNegative,
  moneyMax: nonNegative,
  /** 满级折算金钱（铜）：XPValue(80) × 6，NO_MONEY_FROM_XP 为 0 */
  moneyMaxLevel: nonNegative,
  /** 展示用奖励法术（图标） */
  displaySpellId: nonNegative,
  /** 交任务时施放的法术 */
  spellCastId: z.number().int(),
  /** 击杀荣誉倍率 */
  honorKills: z.number(),
  honorAddition: nonNegative,
  titleId: nonNegative,
  bonusTalents: nonNegative,
  arenaPoints: z.number().int(),
});
export type QuestRewardsJson = z.infer<typeof questRewardsJsonSchema>;

export const questRepRewardJsonSchema = z.object({
  factionId: nonNegative,
  factionNameZh: z.string().default(''),
  /** 换算后的声望值（正为增益、负为损失） */
  value: z.number().int(),
  /** RewardFactionValue 原值（±1–9） */
  valueId: z.number().int(),
  /** RewardFactionOverride 原值（百分之一） */
  override: z.number().int(),
});
export type QuestRepRewardJson = z.infer<typeof questRepRewardJsonSchema>;

/** 任务地图标记点（quest_poi / quest_poi_points），坐标为 WorldMapArea 像素 */
export const questPoiJsonSchema = z.object({
  /** 对应 RequiredNpcOrGo 槽位索引（0–3），-1 为整体标记 */
  objectiveIndex: z.number().int(),
  mapId: nonNegative,
  worldMapAreaId: nonNegative,
  floor: nonNegative,
  priority: nonNegative,
  /** 投影到的目标区域 ID（室外按 WMA AreaID、实例按地图顶级区域）；无法解析为 null */
  zoneId: z.number().int().positive().nullable().default(null),
  points: z
    .array(
      z.object({
        x: z.number().int(),
        y: z.number().int(),
        /** 相对区域地图的百分比定位（0–100），由同步器按 WMA / 楼层包围盒投影；无投影为 null */
        areaX: z.number().min(0).max(100).nullable().default(null),
        areaY: z.number().min(0).max(100).nullable().default(null),
      }),
    )
    .max(32),
});
export type QuestPoiJson = z.infer<typeof questPoiJsonSchema>;

/** 奖励物品原值（固定 / 可选共用），数量与 quest_template 的 Reward*Count 一致 */
export const questRewardItemJsonSchema = z.object({
  itemId: nonNegative,
  count: nonNegative,
});
export type QuestRewardItemJson = z.infer<typeof questRewardItemJsonSchema>;

/** wowdb_quests.detail_json：quest_template / addon / locale / POI 原值，全部带默认值 */
export const questDetailJsonSchema = z.object({
  /** AC Method（quest_template.QuestType）：0 自动完成 / 1 需交任务 / 2 不可用 */
  method: nonNegative.max(2),
  levelDynamic: z.boolean().default(false),
  questFlags: nonNegative.default(0),
  specialFlags: nonNegative.default(0),
  /** quest_template.RewardNextQuest：交任务后客户端提示接续 */
  rewardNextQuest: nonNegative.default(0),
  poiContinent: z.number().int().default(-1),
  poiX: z.number().default(0),
  poiY: z.number().default(0),
  /** 对立阵营对应任务（player_factionchange_quests） */
  factionCounterpartId: nonNegative.nullable().default(null),
  /** QuestSort 分类名（分类排序才有） */
  sortNameZh: z.string().default(''),
  sortNameEn: z.string().default(''),
  /** QuestInfo 类型名 */
  typeNameZh: z.string().default(''),
  typeNameEn: z.string().default(''),
  text: z.object({ zh: questTextSchema, en: questTextSchema }),
  /** RequiredNpcOrGo 4 + RequiredItemId 6 + 击杀玩家 1 = 最多 11 条 */
  objectives: z.array(questObjectiveJsonSchema).max(11),
  requirements: questRequirementsJsonSchema,
  rewards: questRewardsJsonSchema,
  repRewards: z.array(questRepRewardJsonSchema).max(5),
  /** 目标槽位对应的任务提供物品（ItemDrop1–4，供 npc / object 目标掉落） */
  itemDrops: z
    .array(
      z.object({ itemId: nonNegative, count: nonNegative, objectiveIndex: nonNegative.max(3) }),
    )
    .max(4),
  /** 固定奖励物品与数量（RewardItemId1–4 / RewardAmount1–4），名字由接口层联表补齐 */
  rewardItems: z.array(questRewardItemJsonSchema).max(4),
  /** 可选奖励物品与数量（RewardChoiceItemID1–6 / RewardChoiceItemCount1–6） */
  choiceItems: z.array(questRewardItemJsonSchema).max(6),
  poi: z.array(questPoiJsonSchema).max(100),
});
export type QuestDetailJson = z.infer<typeof questDetailJsonSchema>;

// ------------------------------------------------------------
// 接口出参
// ------------------------------------------------------------

/** GET /quests/categories 出参行：QuestSort 分类（按任务数降序） */
export const questCategorySchema = z.object({
  id: z.number().int().positive(),
  nameZh: z.string().default(''),
  nameEn: z.string().default(''),
  questCount: nonNegative,
});
export type QuestCategory = z.infer<typeof questCategorySchema>;

export const questCategoryListSchema = z.array(questCategorySchema).max(64);
export type QuestCategoryList = z.infer<typeof questCategoryListSchema>;

/** GET /quests/:id 出参：列表字段 + detail_json + 联表补齐名字的目标 / 奖励 / 系列 / 发布者 */
export const questDetailSchema = questSummarySchema.extend({
  /** 列表不可见（CU_FLAGS.EXCLUDE_FOR_LISTVIEW）：追踪 / 内部任务，仅能直达详情 */
  excluded: z.boolean(),
  /** 运营禁用（核心 disables 表）：服务器拒绝接取，详情页标注「已禁用」 */
  serverDisabled: z.boolean(),
  detail: questDetailJsonSchema,
  objectives: z.array(questObjectiveSchema).max(11),
  rewardItems: z.array(questItemRewardSchema).max(4),
  choiceItems: z.array(questItemRewardSchema).max(6),
  /** 系列：prev 为前置（含 NextQuestID 反推），next 为后续（含 PrevQuestID 反推） */
  series: z.object({
    prev: z.array(questSeriesRefSchema).max(20),
    next: z.array(questSeriesRefSchema).max(20),
  }),
  counterpart: questRefSchema.nullable(),
  /** 发布者：接任务的 NPC / 物体 / 物品（item_template.startquest） */
  providedBy: z.array(questRelatedRefSchema).max(100),
  /** 开始任务时给予的物品（SrcItemId）；派生库无此物品为 null */
  providedItem: questItemRefSchema.nullable(),
  turnedInBy: z.array(questRelatedRefSchema).max(100),
});
export type QuestDetail = z.infer<typeof questDetailSchema>;

/** GET /npcs/:id/quests、/objects/:id/quests 出参：该 NPC / 物体发布、交付与作为目标的任务 */
export const entityQuestsSchema = z.object({
  starts: z.array(questRefSchema).max(100),
  ends: z.array(questRefSchema).max(100),
  objectiveOf: z.array(questRefSchema).max(100),
});
export type EntityQuests = z.infer<typeof entityQuestsSchema>;

/** 奖励该物品的任务（count 为发放数量，choice 标记是否可选奖励） */
export const questItemRewardRefSchema = questRefSchema.extend({
  choice: z.boolean(),
  count: nonNegative,
});

/** GET /items/:id/quests 出参：使用该物品开始 / 奖励该物品 / 需上交该物品 / 开始任务时给予该物品的任务 */
export const itemQuestsSchema = z.object({
  /** item_template.startquest */
  starts: z.array(questRefSchema).max(100),
  rewardedBy: z.array(questItemRewardRefSchema).max(100),
  requiredBy: z.array(questRefSchema).max(100),
  providedFor: z.array(questRefSchema).max(100),
});
export type ItemQuests = z.infer<typeof itemQuestsSchema>;
