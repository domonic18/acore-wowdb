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

/** 品质英文名（enUS 客户端 ItemQuality），键集必须与 QUALITY_NAMES_ZH 一致 */
export const QUALITY_NAMES_EN = {
  0: 'Poor',
  1: 'Common',
  2: 'Uncommon',
  3: 'Rare',
  4: 'Epic',
  5: 'Legendary',
  6: 'Artifact',
  7: 'Heirloom',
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
  /** 运营方显式禁用（item_template 弃用位 / disables 表 / 封禁模块）：列表与搜索隐藏，详情直达标注 */
  SERVER_DISABLED: 0x04,
} as const;

/** item_template.Flags：物品弃用位（"Cannot equip or use"，客户端不再展示获取途径；核心不强制拦截） */
export const ITEM_FLAG_DEPRECATED = 0x10;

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
  'event',
  'skill',
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

/**
 * 实体类型 → 站内语义路由段（/item/49623）。
 * 坐骑没有独立详情页：坐骑以召唤法术承载，检索行的 entity_id 即坐骑法术 ID，故 mount 复用 spell 段
 */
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
  mount: 'spell',
  title: 'title',
  currency: 'currency',
  event: 'event',
  skill: 'skill',
} as const satisfies Record<EntityType, string>;

/**
 * 实体类型 → 列表页路由段（/items）。
 * 坐骑只有列表页（详情复用 spell 段），其余 13 类与详情段成对；AoWoW 兼容重定向、流量归类与 web 路由契约测试都从这里取段
 */
export const ENTITY_LIST_SEGMENTS = {
  item: 'items',
  npc: 'npcs',
  quest: 'quests',
  spell: 'spells',
  object: 'objects',
  achievement: 'achievements',
  zone: 'zones',
  faction: 'factions',
  item_set: 'item-sets',
  mount: 'mounts',
  title: 'titles',
  currency: 'currencies',
  event: 'events',
  skill: 'skills',
} as const satisfies Record<EntityType, string>;

/**
 * 套装分类（wowdb_item_sets.set_type），由同步器按优先级推导：
 * 专业（RequiredSkill>0）→ PvP（名称含角斗士 / 军衔）→ 节日 → 团队套装（≥5 件且最高装等 ≥ 76，T2 起）
 * → 副本套装（≥3 件）→ 其他。
 */
export const ITEM_SET_TYPES = ['tier', 'pvp', 'dungeon', 'profession', 'event', 'other'] as const;
export type ItemSetType = (typeof ITEM_SET_TYPES)[number];

export const ITEM_SET_TYPE_NAMES_ZH: Readonly<Record<ItemSetType, string>> = {
  tier: '团队套装',
  pvp: 'PvP 套装',
  dungeon: '副本套装',
  profession: '专业套装',
  event: '节日套装',
  other: '其他套装',
};

export const ITEM_SET_TYPE_NAMES_EN: Readonly<Record<ItemSetType, string>> = {
  tier: 'Raid Set',
  pvp: 'PvP Set',
  dungeon: 'Dungeon Set',
  profession: 'Profession Set',
  event: 'Holiday Set',
  other: 'Other Set',
};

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

/** 物品大类英文名（enUS ItemSubClass.dbc 的 classname 列），键集必须与 ITEM_CLASS_NAMES_ZH 一致 */
export const ITEM_CLASS_NAMES_EN: Readonly<Record<number, string>> = {
  0: 'Consumable',
  1: 'Container',
  2: 'Weapon',
  3: 'Gem',
  4: 'Armor',
  5: 'Enchantment',
  6: 'Projectile',
  7: 'Trade Goods',
  8: 'Generic',
  9: 'Recipe',
  10: 'Currency',
  11: 'Quiver',
  12: 'Quest',
  13: 'Key',
  14: 'Permanent',
  15: 'Miscellaneous',
  16: 'Glyph',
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

/**
 * 物品子类英文名：武器子类同样只存基础名（Axe / Mace / Sword），单双手由 utils/item.ts 拼接。
 * 键集（外层与内层）必须与 ITEM_SUBCLASS_NAMES_ZH 完全一致。
 */
export const ITEM_SUBCLASS_NAMES_EN: Readonly<Record<number, Readonly<Record<number, string>>>> = {
  0: {
    0: 'Miscellaneous',
    1: 'Potion',
    2: 'Elixir',
    3: 'Flask',
    4: 'Scroll',
    5: 'Food & Drink',
    6: 'Item Enhancement',
    7: 'Bandage',
    8: 'Other',
  },
  1: {
    0: 'Bag',
    1: 'Soul Bag',
    2: 'Herb Bag',
    3: 'Enchanting Bag',
    4: 'Engineering Bag',
    5: 'Gem Bag',
    6: 'Mining Bag',
    7: 'Leatherworking Bag',
    8: 'Inscription Bag',
  },
  2: {
    0: 'Axe',
    1: 'Axe',
    2: 'Bow',
    3: 'Gun',
    4: 'Mace',
    5: 'Mace',
    6: 'Polearm',
    7: 'Sword',
    8: 'Sword',
    10: 'Staff',
    13: 'Fist Weapon',
    14: 'Miscellaneous',
    15: 'Dagger',
    16: 'Thrown',
    18: 'Crossbow',
    19: 'Wand',
    20: 'Fishing Pole',
  },
  3: {
    0: 'Red',
    1: 'Blue',
    2: 'Yellow',
    3: 'Purple',
    4: 'Green',
    5: 'Orange',
    6: 'Meta',
    7: 'Simple',
    8: 'Prismatic',
  },
  4: {
    0: 'Miscellaneous',
    1: 'Cloth',
    2: 'Leather',
    3: 'Mail',
    4: 'Plate',
    6: 'Shield',
    7: 'Libram',
    8: 'Idol',
    9: 'Totem',
    10: 'Sigil',
  },
  5: { 0: 'Enchantment' },
  6: { 2: 'Arrow', 3: 'Bullet' },
  7: {
    0: 'Trade Goods',
    1: 'Parts',
    2: 'Explosives',
    3: 'Devices',
    4: 'Jewelcrafting',
    5: 'Cloth',
    6: 'Leather',
    7: 'Metal & Stone',
    8: 'Meat',
    9: 'Herb',
    10: 'Elemental',
    11: 'Other',
    12: 'Enchanting',
    13: 'Materials',
    14: 'Item Enchantment',
    15: 'Weapon Enchantment',
  },
  8: { 0: 'Other' },
  9: {
    0: 'Book',
    1: 'Leatherworking',
    2: 'Tailoring',
    3: 'Engineering',
    4: 'Blacksmithing',
    5: 'Cooking',
    6: 'Alchemy',
    7: 'First Aid',
    8: 'Enchanting',
    9: 'Fishing',
    10: 'Jewelcrafting',
    11: 'Inscription',
  },
  10: { 0: 'Currency' },
  11: { 2: 'Quiver', 3: 'Ammo Pouch' },
  12: { 0: 'Quest' },
  13: { 0: 'Key', 1: 'Lockpick' },
  14: { 0: 'Permanent' },
  15: { 0: 'Junk', 1: 'Reagent', 2: 'Companion Pet', 3: 'Holiday', 4: 'Other', 5: 'Mount' },
  16: {
    1: 'Warrior Glyph',
    2: 'Paladin Glyph',
    3: 'Hunter Glyph',
    4: 'Rogue Glyph',
    5: 'Priest Glyph',
    6: 'Death Knight Glyph',
    7: 'Shaman Glyph',
    8: 'Mage Glyph',
    9: 'Warlock Glyph',
    11: 'Druid Glyph',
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

/** 装备槽位英文名（enUS InventoryType.dbc），键集必须与 INVENTORY_TYPE_NAMES_ZH 一致 */
export const INVENTORY_TYPE_NAMES_EN: Readonly<Record<number, string>> = {
  1: 'Head',
  2: 'Neck',
  3: 'Shoulder',
  4: 'Shirt',
  5: 'Chest',
  6: 'Waist',
  7: 'Legs',
  8: 'Feet',
  9: 'Wrist',
  10: 'Hands',
  11: 'Finger',
  12: 'Trinket',
  13: 'One-Hand',
  14: 'Shield',
  15: 'Ranged',
  16: 'Back',
  17: 'Two-Hand',
  18: 'Bag',
  19: 'Tabard',
  20: 'Robe',
  21: 'Main Hand',
  22: 'Off Hand',
  23: 'Held In Off-Hand',
  24: 'Ammo',
  25: 'Thrown',
  26: 'Ranged',
  27: 'Quiver',
  28: 'Relic',
};

/** 绑定类型（3.3.5a ItemBondingType），0 为不绑定（无文案） */
export const BONDING_NAMES_ZH: Readonly<Record<number, string>> = {
  1: '拾取后绑定',
  2: '装备后绑定',
  3: '使用后绑定',
  4: '任务物品',
};

/** 绑定类型英文名，键集必须与 BONDING_NAMES_ZH 一致 */
export const BONDING_NAMES_EN: Readonly<Record<number, string>> = {
  1: 'Binds when picked up',
  2: 'Binds when equipped',
  3: 'Binds when used',
  4: 'Quest Item',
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

// ------------------------------------------------------------
// 任务（quest_template.Flags / quest_template_addon.SpecialFlags，QuestDef.h）
// ------------------------------------------------------------

/** 任务阵营归属（wowdb_quests.side）：1 联盟 / 2 部落 / 3 双方，由 AllowableRaces 推导；类型见 contracts/quest.ts */
export const QUEST_SIDE_NAMES_ZH: Readonly<Record<1 | 2 | 3, string>> = {
  1: '联盟',
  2: '部落',
  3: '双方',
};

export const QUEST_SIDE_NAMES_EN: Readonly<Record<1 | 2 | 3, string>> = {
  1: 'Alliance',
  2: 'Horde',
  3: 'Both',
};

/** quest_template.Flags 位（QuestDef.h QuestFlags）；只收录对玩家可见语义的位 */
export const QUEST_FLAGS = {
  /** 玩家死亡即失败 */
  STAY_ALIVE: 0x00000001,
  /** 可分享给队友 */
  SHARABLE: 0x00000008,
  /** 可在团队中完成 */
  RAID: 0x00000040,
  /** 满级不再把经验折算成金钱 */
  NO_MONEY_FROM_XP: 0x00000100,
  /** 完成即自动奖励，从不进任务日志：不进列表 */
  TRACKING: 0x00000400,
  DAILY: 0x00001000,
  /** 任务进行中强制开启 PvP */
  FLAGS_PVP: 0x00002000,
  /** 非常规可接（脚本 / 事件专用）：不进列表 */
  UNAVAILABLE: 0x00004000,
  WEEKLY: 0x00008000,
} as const;

/** 不进列表的任务标志位（TRACKING 自动奖励、UNAVAILABLE 非常规可接） */
export const QUEST_EXCLUDE_FLAGS = QUEST_FLAGS.TRACKING | QUEST_FLAGS.UNAVAILABLE;

/** quest_template_addon.SpecialFlags 位（QuestDef.h）；EXPLORATION_OR_EVENT 表示由探索 / 脚本完成而非显式目标 */
export const QUEST_SPECIAL_FLAGS = {
  REPEATABLE: 0x01,
  EXPLORATION_OR_EVENT: 0x02,
  MONTHLY: 0x10,
} as const;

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

/** 属性类型英文名（enUS ItemModType），键集必须与 STAT_TYPE_NAMES_ZH 一致 */
export const STAT_TYPE_NAMES_EN: Readonly<Record<number, string>> = {
  0: 'Mana',
  1: 'Health',
  3: 'Agility',
  4: 'Strength',
  5: 'Intellect',
  6: 'Spirit',
  7: 'Stamina',
  12: 'Defense Rating',
  13: 'Dodge Rating',
  14: 'Parry Rating',
  15: 'Block Rating',
  16: 'Melee Hit Rating',
  17: 'Ranged Hit Rating',
  18: 'Spell Hit Rating',
  19: 'Melee Crit Rating',
  20: 'Ranged Crit Rating',
  21: 'Spell Crit Rating',
  22: 'Melee Hit Avoidance Rating',
  23: 'Ranged Hit Avoidance Rating',
  24: 'Spell Hit Avoidance Rating',
  25: 'Melee Crit Avoidance Rating',
  26: 'Ranged Crit Avoidance Rating',
  27: 'Spell Crit Avoidance Rating',
  28: 'Melee Haste Rating',
  29: 'Ranged Haste Rating',
  30: 'Spell Haste Rating',
  31: 'Hit Rating',
  32: 'Crit Rating',
  33: 'Hit Avoidance Rating',
  34: 'Crit Avoidance Rating',
  35: 'Resilience Rating',
  36: 'Haste Rating',
  37: 'Expertise Rating',
  38: 'Attack Power',
  39: 'Ranged Attack Power',
  41: 'Healing',
  42: 'Spell Damage',
  43: 'Mana per 5 sec',
  44: 'Armor Penetration Rating',
  45: 'Spell Power',
  46: 'Health per 5 sec',
  47: 'Spell Penetration',
  48: 'Block Value',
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
/** wowdb_loot_index.loot_type：11 类预展开掉落来源 */
export const LOOT_TYPES = [
  'creature',
  'gameobject',
  'item',
  'fishing',
  'skinning',
  'disenchant',
  'prospecting',
  'milling',
  'pickpocketing',
  'mail',
  'spell',
] as const;
export type LootType = (typeof LOOT_TYPES)[number];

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

/** 精英类型英文名，键集必须与 CREATURE_RANK_NAMES_ZH 一致 */
export const CREATURE_RANK_NAMES_EN: Readonly<Record<number, string>> = {
  0: 'Normal',
  1: 'Elite',
  2: 'Rare Elite',
  3: 'World Boss',
  4: 'Rare',
  5: 'Unknown',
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

/** 单位职业英文名，键集必须与 UNIT_CLASS_NAMES_ZH 一致 */
export const UNIT_CLASS_NAMES_EN: Readonly<Record<number, string>> = {
  1: 'Warrior',
  2: 'Paladin',
  4: 'Mage',
  8: 'Warlock',
};

/** 玩家职业位掩码（SharedDefines.h Classes：1 战士 … 1024 德鲁伊），用于任务 / 物品的 AllowableClasses */
export const PLAYER_CLASS_MASK_NAMES_ZH: Readonly<Record<number, string>> = {
  1: '战士',
  2: '圣骑士',
  4: '猎人',
  8: '潜行者',
  16: '牧师',
  32: '死亡骑士',
  64: '萨满祭司',
  128: '法师',
  256: '术士',
  1024: '德鲁伊',
};

/** 玩家职业英文名，键集必须与 PLAYER_CLASS_MASK_NAMES_ZH 一致 */
export const PLAYER_CLASS_MASK_NAMES_EN: Readonly<Record<number, string>> = {
  1: 'Warrior',
  2: 'Paladin',
  4: 'Hunter',
  8: 'Rogue',
  16: 'Priest',
  32: 'Death Knight',
  64: 'Shaman',
  128: 'Mage',
  256: 'Warlock',
  1024: 'Druid',
};

/** 玩家职业色（3.3.5a 客户端 RAID_CLASS_COLORS），按 ChrClasses.dbc 职业 ID 索引（3.3.5 无 10） */
export const PLAYER_CLASS_COLORS: Readonly<Record<number, string>> = {
  1: '#c79c6e',
  2: '#f58cba',
  3: '#abd473',
  4: '#fff569',
  5: '#ffffff',
  6: '#c41f3b',
  7: '#0070de',
  8: '#69ccf0',
  9: '#9482c9',
  11: '#ff7d0a',
};

/** 玩家种族位掩码（SharedDefines.h Races：1 人类 … 1024 德莱尼；3.3.5 无狼人 / 地精位） */
export const PLAYER_RACE_MASK_NAMES_ZH: Readonly<Record<number, string>> = {
  1: '人类',
  2: '兽人',
  4: '矮人',
  8: '暗夜精灵',
  16: '亡灵',
  32: '牛头人',
  64: '侏儒',
  128: '巨魔',
  512: '血精灵',
  1024: '德莱尼',
};

/** 玩家种族英文名，键集必须与 PLAYER_RACE_MASK_NAMES_ZH 一致 */
export const PLAYER_RACE_MASK_NAMES_EN: Readonly<Record<number, string>> = {
  1: 'Human',
  2: 'Orc',
  4: 'Dwarf',
  8: 'Night Elf',
  16: 'Undead',
  32: 'Tauren',
  64: 'Gnome',
  128: 'Troll',
  512: 'Blood Elf',
  1024: 'Draenei',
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

/** npc_flags 位 → 英文职能标签（enUS 客户端字符串），键集必须与 NPC_FLAG_LABELS_ZH 一致 */
export const NPC_FLAG_LABELS_EN: Readonly<Record<number, string>> = {
  0x00000001: 'Gossip',
  0x00000002: 'Questgiver',
  0x00000010: 'Trainer',
  0x00000020: 'Class Trainer',
  0x00000040: 'Profession Trainer',
  0x00001000: 'Repairer',
  0x00002000: 'Flight Master',
  0x00004000: 'Spirit Healer',
  0x00008000: 'Spirit Guide',
  0x00010000: 'Innkeeper',
  0x00020000: 'Banker',
  0x00040000: 'Petitioner',
  0x00080000: 'Tabard Designer',
  0x00100000: 'Battle Master',
  0x00200000: 'Auctioneer',
  0x00400000: 'Stable Master',
  0x00800000: 'Guild Banker',
  0x01000000: 'Spell Click',
  0x02000000: 'Vehicle',
  0x04000000: 'Mailbox',
};

// ------------------------------------------------------------
// 区域 / 物体 / 阵营 静态名（AzerothCore 3.3.5a）
// ------------------------------------------------------------

/** wowdb_zones.zone_type，顺序与 Map.dbc InstanceType 一致（0 大陆 / 1 副本 / 2 团队副本 / 3 战场 / 4 竞技场） */
export const ZONE_TYPES = ['outdoor', 'dungeon', 'raid', 'battleground', 'arena'] as const;
export type ZoneType = (typeof ZONE_TYPES)[number];

export const ZONE_TYPE_NAMES_ZH: Readonly<Record<ZoneType, string>> = {
  outdoor: '户外区域',
  dungeon: '副本',
  raid: '团队副本',
  battleground: '战场',
  arena: '竞技场',
};

export const ZONE_TYPE_NAMES_EN: Readonly<Record<ZoneType, string>> = {
  outdoor: 'Zone',
  dungeon: 'Dungeon',
  raid: 'Raid',
  battleground: 'Battleground',
  arena: 'Arena',
};

/** 资料片序号（Map.dbc Expansion）：0 经典旧世 / 1 燃烧的远征 / 2 巫妖王之怒 */
export const EXPANSION_NAMES_ZH: Readonly<Record<number, string>> = {
  0: '经典旧世',
  1: '燃烧的远征',
  2: '巫妖王之怒',
};

export const EXPANSION_NAMES_EN: Readonly<Record<number, string>> = {
  0: 'Classic',
  1: 'The Burning Crusade',
  2: 'Wrath of the Lich King',
};

/** gameobject_template.type（SharedDefines.h GameObjectTypes），对应 wowdb_objects.object_type */
export const GAMEOBJECT_TYPE_NAMES_ZH: Readonly<Record<number, string>> = {
  0: '门',
  1: '按钮',
  2: '任务给予者',
  3: '箱子',
  4: '灵魂医者',
  5: '通用物件',
  6: '陷阱',
  7: '座椅',
  8: '法术焦点',
  9: '文本',
  10: '交互物件',
  11: '交通工具',
  12: '范围伤害',
  13: '摄像机',
  14: '地图物件',
  15: '动态交通',
  16: '决斗裁判',
  17: '钓鱼点',
  18: '召唤仪式',
  19: '信箱',
  20: '拍卖行',
  21: '岗哨',
  22: '施法者',
  23: '集合石',
  24: '旗帜',
  25: '钓鱼池',
  26: '掉落旗帜',
  27: '小游戏',
  28: '彩票亭',
  29: '争夺点',
  30: '光环发生器',
  31: '副本难度',
  32: '理发椅',
  33: '可破坏建筑',
  34: '公会银行',
  35: '活板门',
};

/** gameobject_template.type 英文名，键集必须与 GAMEOBJECT_TYPE_NAMES_ZH 一致 */
export const GAMEOBJECT_TYPE_NAMES_EN: Readonly<Record<number, string>> = {
  0: 'Door',
  1: 'Button',
  2: 'Quest Giver',
  3: 'Chest',
  4: 'Binder',
  5: 'Generic',
  6: 'Trap',
  7: 'Chair',
  8: 'Spell Focus',
  9: 'Text',
  10: 'Goober',
  11: 'Transport',
  12: 'Area Damage',
  13: 'Camera',
  14: 'Map Object',
  15: 'MO Transport',
  16: 'Duel Arbiter',
  17: 'Fishing Node',
  18: 'Summoning Ritual',
  19: 'Mailbox',
  20: 'Auctionhouse',
  21: 'Guardpost',
  22: 'Spellcaster',
  23: 'Meeting Stone',
  24: 'Flagstand',
  25: 'Fishing Hole',
  26: 'Flagdrop',
  27: 'Mini Game',
  28: 'Lottery Kiosk',
  29: 'Capture Point',
  30: 'Aura Generator',
  31: 'Dungeon Difficulty',
  32: 'Barber Chair',
  33: 'Destructible Building',
  34: 'Guild Bank',
  35: 'Trapdoor',
};

/** wowdb_objects.type 对应的 GameObjectTypes 枚举值（列表筛选键） */
export const GAMEOBJECT_TYPES_CHEST = 3;
export const GAMEOBJECT_TYPES_FISHINGHOLE = 25;

/**
 * 阵营归属（wowdb_creatures.side / 任务 AllowableRaces 推导）：0 中立 / 无阵营，1 联盟，2 部落，3 双方。
 * 与 AreaTable.dbc FactionGroupMask 的位含义（2 联盟 / 4 部落）不同，勿混用。
 */
export const SIDE_NAMES_ZH: Readonly<Record<number, string>> = {
  0: '中立',
  1: '联盟',
  2: '部落',
  3: '双方',
};

export const SIDE_NAMES_EN: Readonly<Record<number, string>> = {
  0: 'Neutral',
  1: 'Alliance',
  2: 'Horde',
  3: 'Both',
};

/** 对玩家阵营的反应（wowdb_creatures.detail_json.reaction.*） */
export const REACTION_VALUES = ['friendly', 'neutral', 'hostile'] as const;
export type Reaction = (typeof REACTION_VALUES)[number];

export const REACTION_NAMES_ZH: Readonly<Record<Reaction, string>> = {
  friendly: '友善',
  neutral: '中立',
  hostile: '敌对',
};

export const REACTION_NAMES_EN: Readonly<Record<Reaction, string>> = {
  friendly: 'Friendly',
  neutral: 'Neutral',
  hostile: 'Hostile',
};

/** 阵营声望等级（SharedDefines.h ReputationRank 0–7，物品 / 配方的 requiredReputationRank） */
export const REPUTATION_RANK_NAMES_ZH: Readonly<Record<number, string>> = {
  0: '仇恨',
  1: '敌对',
  2: '冷淡',
  3: '中立',
  4: '友善',
  5: '尊敬',
  6: '崇敬',
  7: '崇拜',
};

export const REPUTATION_RANK_NAMES_EN: Readonly<Record<number, string>> = {
  0: 'Hated',
  1: 'Hostile',
  2: 'Unfriendly',
  3: 'Neutral',
  4: 'Friendly',
  5: 'Honored',
  6: 'Revered',
  7: 'Exalted',
};
