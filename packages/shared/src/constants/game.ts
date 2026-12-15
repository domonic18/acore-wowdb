/** 物品品质（3.3.5a ItemQuality） */
export const ITEM_QUALITIES = [0, 1, 2, 3, 4, 5, 6, 7] as const;
export type ItemQuality = (typeof ITEM_QUALITIES)[number];

export const QUALITY_NAMES_ZH = {
  0: '粗糙',
  1: '普通',
  2: '优秀',
  3: '精良',
  4: '史诗',
  5: '传说',
  6: '神器',
  7: '传家宝',
} as const satisfies Record<ItemQuality, string>;

/** 与游戏客户端一致的品质色 */
export const QUALITY_COLORS = {
  0: '#9d9d9d',
  1: '#ffffff',
  2: '#1eff00',
  3: '#0070dd',
  4: '#a335ee',
  5: '#ff8000',
  6: '#e6cc80',
  7: '#e6cc80',
} as const satisfies Record<ItemQuality, string>;

/**
 * cu_flags 分级可见性位掩码（对标 AoWoW / db.nfuwow.com）：
 * 全量入库不物理删除，靠软标记保证列表与搜索结果干净。
 */
export const CU_FLAGS = {
  /** 触发器怪、占位武器、[PH]/[DND] 测试项：默认排除出列表/搜索联想/地图刷点，ID 直达仍可见 */
  EXCLUDE_FOR_LISTVIEW: 0x01,
  /** 无任何获取来源的绝版物：保留可见但标注不可获取并降权 */
  UNAVAILABLE: 0x02,
} as const;

/** 派生库统一检索表覆盖的实体类型 */
export const ENTITY_TYPES = [
  'item',
  'npc',
  'quest',
  'spell',
  'object',
  'achievement',
  'zone',
  'faction',
  'item_set',
  'mount',
  'title',
  'currency',
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

/** 实体类型 → 站内语义路由段（/item/49623） */
export const ENTITY_PATH_SEGMENTS = {
  item: 'item',
  npc: 'npc',
  quest: 'quest',
  spell: 'spell',
  object: 'object',
  achievement: 'achievement',
  zone: 'zone',
  faction: 'faction',
  item_set: 'item-set',
  mount: 'mount',
  title: 'title',
  currency: 'currency',
} as const satisfies Record<EntityType, string>;

// ------------------------------------------------------------
// 物品静态中文名（3.3.5a ItemClass / ItemSubClass / InventoryType）
// ------------------------------------------------------------

/** 物品大类 0–16，对应 wowdb_items.item_class */
export const ITEM_CLASS_NAMES_ZH: Readonly<Record<number, string>> = {
  0: '消耗品',
  1: '容器',
  2: '武器',
  3: '宝石',
  4: '护甲',
  5: '附魔材料',
  6: '投射武器',
  7: '商品',
  8: '通用',
  9: '配方',
  10: '货币',
  11: '箭袋',
  12: '任务',
  13: '钥匙',
  14: '永久',
  15: '杂项',
  16: '雕文',
};

/**
 * 物品子类：外层键为 item_class，内层键为 item_subclass（已对照真实 acore_world 分布核实）。
 * 武器子类只存基础名（斧/锤/剑），单双手由 utils/item.ts 按装备槽位拼接；
 * 雕文子类即职业 ID；商品子类编号与客户端顺序不同（1 零件 / 2 爆炸物 / 3 装置 …），勿凭记忆填写。
 */
export const ITEM_SUBCLASS_NAMES_ZH: Readonly<Record<number, Readonly<Record<number, string>>>> = {
  0: {
    0: '杂项',
    1: '药水',
    2: '药剂',
    3: '精炼药剂',
    4: '卷轴',
    5: '食物和饮料',
    6: '物品强化',
    7: '绷带',
    8: '其他',
  },
  1: {
    0: '容器',
    1: '灵魂袋',
    2: '草药袋',
    3: '附魔袋',
    4: '工程学袋',
    5: '宝石袋',
    6: '采矿袋',
    7: '制皮袋',
    8: '铭文袋',
  },
  2: {
    0: '斧',
    1: '斧',
    2: '弓',
    3: '枪械',
    4: '锤',
    5: '锤',
    6: '长柄武器',
    7: '剑',
    8: '剑',
    10: '法杖',
    13: '拳套',
    14: '杂项',
    15: '匕首',
    16: '投掷武器',
    18: '弩',
    19: '魔杖',
    20: '鱼竿',
  },
  3: {
    0: '红色',
    1: '蓝色',
    2: '黄色',
    3: '紫色',
    4: '绿色',
    5: '橙色',
    6: '多彩',
    7: '朴素',
    8: '棱彩',
  },
  4: {
    0: '杂项',
    1: '布甲',
    2: '皮甲',
    3: '锁甲',
    4: '板甲',
    6: '盾牌',
    7: '圣契',
    8: '神像',
    9: '图腾',
    10: '魔印',
  },
  5: { 0: '附魔材料' },
  6: { 2: '箭矢', 3: '子弹' },
  7: {
    0: '普通',
    1: '零件',
    2: '爆炸物',
    3: '装置',
    4: '珠宝加工',
    5: '布料',
    6: '皮革',
    7: '金属与石头',
    8: '肉类',
    9: '草药',
    10: '元素',
    11: '其他',
    12: '附魔材料',
    13: '材料',
    14: '物品附魔',
    15: '武器附魔',
  },
  8: { 0: '其他' },
  9: {
    0: '书籍',
    1: '制皮',
    2: '裁缝',
    3: '工程学',
    4: '锻造',
    5: '烹饪',
    6: '炼金术',
    7: '急救',
    8: '附魔',
    9: '钓鱼',
    10: '珠宝加工',
    11: '铭文',
  },
  10: { 0: '货币' },
  11: { 2: '箭袋', 3: '弹药袋' },
  12: { 0: '任务' },
  13: { 0: '钥匙', 1: '开锁工具' },
  14: { 0: '永久' },
  15: { 0: '垃圾', 1: '材料', 2: '宠物', 3: '节日', 4: '其他', 5: '坐骑' },
  16: {
    1: '战士雕文',
    2: '圣骑士雕文',
    3: '猎人雕文',
    4: '潜行者雕文',
    5: '牧师雕文',
    6: '死亡骑士雕文',
    7: '萨满祭司雕文',
    8: '法师雕文',
    9: '术士雕文',
    11: '德鲁伊雕文',
  },
};

/** 装备槽位（3.3.5a InventoryType 0–28），对应 wowdb_items.inventory_type；0 为不可装备 */
export const INVENTORY_TYPE_NAMES_ZH: Readonly<Record<number, string>> = {
  1: '头部',
  2: '颈部',
  3: '肩部',
  4: '衬衣',
  5: '胸部',
  6: '腰部',
  7: '腿部',
  8: '脚',
  9: '手腕',
  10: '手',
  11: '手指',
  12: '饰品',
  13: '单手',
  14: '盾牌',
  15: '远程',
  16: '背部',
  17: '双手',
  18: '容器',
  19: '战袍',
  20: '长袍',
  21: '主手',
  22: '副手',
  23: '副手物品',
  24: '弹药',
  25: '投掷',
  26: '远程',
  27: '箭袋',
  28: '圣物',
};

/** 绑定类型（3.3.5a ItemBondingType），0 为不绑定（无文案） */
export const BONDING_NAMES_ZH: Readonly<Record<number, string>> = {
  1: '拾取后绑定',
  2: '装备后绑定',
  3: '使用后绑定',
  4: '任务物品',
};

/**
 * 玩家可选种族位掩码 = `1 << (RACE_X - 1)`（SharedDefines.h RaceMasks）。Races 枚举 9 号留给地精，
 * 所以血精灵 = 10 → 位 9、德莱尼 = 11 → 位 10，不能按「第 N 个种族」顺推。
 * 与源库实测一致：联盟专属坐骑 AllowableRace = 1101（马缰绳），部落专属 = 690（狼号角 / 迅猛龙）。
 */
export const RACE_MASK_ALLIANCE = ((1 << 0) | (1 << 2) | (1 << 3) | (1 << 6) | (1 << 10)) >>> 0;
/** 部落 = 兽人 / 亡灵 / 牛头人 / 巨魔 / 血精灵 */
export const RACE_MASK_HORDE = ((1 << 1) | (1 << 4) | (1 << 5) | (1 << 7) | (1 << 9)) >>> 0;

/** 物品可用阵营（由 item_template.AllowableRaces 推导），对应列表筛选 `side` */
export const ITEM_SIDES = ['alliance', 'horde', 'both'] as const;
export type ItemSide = (typeof ITEM_SIDES)[number];

/** 属性类型（3.3.5a ItemModType），用于 detail_json.stat_list 与 Tooltip 行 */
export const STAT_TYPE_NAMES_ZH: Readonly<Record<number, string>> = {
  0: '法力',
  1: '生命值',
  3: '敏捷',
  4: '力量',
  5: '智力',
  6: '精神',
  7: '耐力',
  12: '防御等级',
  13: '躲闪等级',
  14: '招架等级',
  15: '格挡等级',
  16: '近战命中等级',
  17: '远程命中等级',
  18: '法术命中等级',
  19: '近战暴击等级',
  20: '远程暴击等级',
  21: '法术暴击等级',
  22: '近战命中回避等级',
  23: '远程命中回避等级',
  24: '法术命中回避等级',
  25: '近战暴击回避等级',
  26: '远程暴击回避等级',
  27: '法术暴击回避等级',
  28: '近战急速等级',
  29: '远程急速等级',
  30: '法术急速等级',
  31: '命中等级',
  32: '暴击等级',
  33: '命中回避等级',
  34: '暴击回避等级',
  35: '韧性等级',
  36: '急速等级',
  37: '精准等级',
  38: '攻击强度',
  39: '远程攻击强度',
  41: '治疗效果',
  42: '法术伤害',
  43: '每5秒回复法力',
  44: '护甲穿透等级',
  45: '法术强度',
  46: '每5秒回复生命值',
  47: '法术穿透',
  48: '格挡值',
};

/** 高频属性类型 → wowdb_items 物化列；未覆盖的类型保留在 detail_json.stat_list */
export const STAT_TYPE_COLUMN: Readonly<Record<number, string>> = {
  3: 'stat_agi',
  4: 'stat_str',
  5: 'stat_int',
  6: 'stat_spi',
  7: 'stat_sta',
  31: 'stat_hit',
  32: 'stat_crit',
  35: 'stat_resil',
  36: 'stat_haste',
  38: 'stat_ap',
  44: 'stat_arp',
  45: 'stat_sp',
};

/** 伤害学派（item_template.dmg_type1–5） */
export const DAMAGE_TYPE_NAMES_ZH: Readonly<Record<number, string>> = {
  0: '物理',
  1: '神圣',
  2: '火焰',
  3: '自然',
  4: '冰霜',
  5: '暗影',
  6: '奥术',
};

/** 物品获取来源类型，顺序与 wowdb_item_sources.source_type ENUM 一致 */
export const SOURCE_TYPES = [
  'drop',
  'vendor',
  'quest',
  'craft',
  'achievement',
  'container',
  'fishing',
  'mining',
  'herbalism',
  'skinning',
  'disenchant',
  'prospecting',
  'milling',
  'pickpocket',
  'event',
  'starter',
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

/** 来源位掩码：第 i 位对应 SOURCE_TYPES[i]，存 wowdb_items.source_mask */
export const SOURCE_MASK = {
  DROP: 1 << 0,
  VENDOR: 1 << 1,
  QUEST: 1 << 2,
  CRAFT: 1 << 3,
  ACHIEVEMENT: 1 << 4,
  CONTAINER: 1 << 5,
  FISHING: 1 << 6,
  MINING: 1 << 7,
  HERBALISM: 1 << 8,
  SKINNING: 1 << 9,
  DISENCHANT: 1 << 10,
  PROSPECTING: 1 << 11,
  MILLING: 1 << 12,
  PICKPOCKET: 1 << 13,
  EVENT: 1 << 14,
  STARTER: 1 << 15,
} as const;

// ------------------------------------------------------------
// NPC 静态中文名与位掩码（AzerothCore 3.3.5a）
// ------------------------------------------------------------

/** creature_template.type_flags 位掩码（SharedDefines.h CreatureTypeFlags） */
export const CREATURE_TYPE_FLAGS = {
  /** 客户端头像等级显示为 ??，免疫击退 */
  BOSS_MOB: 0x00000004,
} as const;

/** creature_template.flags_extra 位掩码（CreatureData.h CreatureFlagsExtra） */
export const CREATURE_FLAGS_EXTRA = {
  /** 触发器生物：玩家不可见，不应出现在列表与搜索 */
  TRIGGER: 0x00000080,
} as const;

/** 精英类型（SharedDefines.h CreatureEliteType），对应 wowdb_creatures.rank_type */
export const CREATURE_RANK_NAMES_ZH: Readonly<Record<number, string>> = {
  0: '普通',
  1: '精英',
  2: '稀有精英',
  3: '世界首领',
  4: '稀有',
  5: '未知',
};

/** 精英类型对应的 NPC 名称着色（对标客户端：普通白 / 精英金 / 稀有精英橙 / 世界首领红 / 稀有绿） */
export const CREATURE_RANK_COLORS: Readonly<Record<number, string>> = {
  0: '#ffffff',
  1: '#ffd100',
  2: '#ff8000',
  3: '#ff2020',
  4: '#1eff00',
  5: '#9d9d9d',
};

/** 单位职业（creature_template.unit_class），仅 1 / 2 / 4 / 8 四个取值 */
export const UNIT_CLASS_NAMES_ZH: Readonly<Record<number, string>> = {
  1: '战士',
  2: '圣骑士',
  4: '法师',
  8: '术士',
};

/**
 * 商人位掩码（UnitDefines.h UNIT_NPC_FLAG_VENDOR_MASK）：任一命中只展示一个「商人」标签，
 * 避免「商人 / 弹药商人 / 食物商人 …」在列表与 Tooltip 里堆叠。
 */
export const NPC_VENDOR_MASK = 0x00000080 | 0x00000100 | 0x00000200 | 0x00000400 | 0x00000800;

/** npc_flags 位 → 中文职能标签（UnitDefines.h UNIT_NPC_FLAG_*，已排除商人位） */
export const NPC_FLAG_LABELS_ZH: Readonly<Record<number, string>> = {
  0x00000001: '对话',
  0x00000002: '任务',
  0x00000010: '训练师',
  0x00000020: '职业训练师',
  0x00000040: '专业训练师',
  0x00001000: '修理',
  0x00002000: '飞行管理员',
  0x00004000: '灵魂医者',
  0x00008000: '灵魂向导',
  0x00010000: '旅店老板',
  0x00020000: '银行',
  0x00040000: '申请',
  0x00080000: '战袍设计师',
  0x00100000: '战场管理员',
  0x00200000: '拍卖师',
  0x00400000: '兽栏管理员',
  0x00800000: '公会银行',
  0x01000000: '法术点击',
  0x02000000: '载具',
  0x04000000: '邮箱',
};
