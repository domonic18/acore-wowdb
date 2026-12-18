import {
  entityDetailPath,
  EXPANSION_NAMES_EN,
  EXPANSION_NAMES_ZH,
  getItemSetTypeName,
  getItemSubclassName,
  INVENTORY_TYPE_NAMES_EN,
  INVENTORY_TYPE_NAMES_ZH,
  ITEM_SET_TYPES,
  ITEM_SUBCLASS_NAMES_EN,
  ITEM_SUBCLASS_NAMES_ZH,
  ZONE_TYPE_NAMES_EN,
  ZONE_TYPE_NAMES_ZH,
  ZONE_TYPES,
  type LocaleText,
} from '@acore-wowdb/shared';

import { classIconName, classIdMask, glyphIconName } from './class-icons';
import {
  ACHIEVEMENT_CATEGORIES,
  ARENAS,
  BATTLEGROUNDS,
  CLASSIC_DUNGEONS,
  CLASSIC_RAIDS,
  CONTINENTS,
  CREATURE_FAMILIES,
  CREATURE_TYPES,
  DK_PET_LINES,
  EASTERN_KINGDOM_ZONES,
  FACTION_PARENTS,
  HUNTER_PET_LINES,
  KALIMDOR_ZONES,
  NORTHREND_ZONES,
  OUTLAND_ZONES,
  PLAYER_CLASSES,
  PROFESSION_LINES,
  QUEST_CLASS_SORTS,
  QUEST_EVENT_SORTS,
  QUEST_MISC_SORTS,
  QUEST_PROFESSION_SORTS,
  RACIAL_LINES,
  SECONDARY_LINES,
  SPEC_LINES,
  TBC_DUNGEONS,
  TBC_RAIDS,
  WARLOCK_PET_LINES,
  WOTLK_DUNGEONS,
  WOTLK_RAIDS,
  ZONES_WITHOUT_QUESTS,
  type NavRef,
} from './nav-data';

export const SITE_NAME_ZH = '老克塔数据库';
export const SITE_NAME_EN = 'LoktaDB';
export const SITE_NAME = `${SITE_NAME_ZH} · ${SITE_NAME_EN}`;
/** 浏览器标签标题：英文界面不再拼接中文名 */
export const SITE_TITLE: LocaleText = { 'zh-CN': SITE_NAME, 'en-US': SITE_NAME_EN };
export const SITE_TAGLINE: LocaleText = {
  'zh-CN': 'AzerothCore 3.3.5a 怀旧服数据库',
  'en-US': 'AzerothCore 3.3.5a database',
};
export const SITE_LOGO_HREF = '/favicon.svg';
export const SITE_COPYRIGHT = '© 2026 lokta.cn';
export const SITE_DISCLAIMER: LocaleText = {
  'zh-CN':
    '非官方粉丝数据库，与 Blizzard Entertainment 无关；World of Warcraft 及相关资料版权归 Blizzard Entertainment 所有。',
  'en-US':
    'Unofficial fan database, not affiliated with Blizzard Entertainment; World of Warcraft and related data are copyrighted by Blizzard Entertainment.',
};

/**
 * 顶栏导航树节点（任意层级递归）：带 children 的节点是分组，`to` 有无决定分组标题是否可点。
 * 标签一律双语静态化（LocaleText），渲染时按当前语言取值。
 */
export interface NavNode {
  /** 同级内唯一：React key 与移动端展开状态路径 */
  readonly key: string;
  readonly label: LocaleText;
  /** 站内链接；带 children 而无 to 的节点是纯分组标题 */
  readonly to?: string;
  /** 图标库名（下拉面板 / 移动端抽屉经 ItemIcon 装饰性渲染） */
  readonly icon?: string;
  readonly children?: readonly NavNode[];
}

export interface NavEntry extends NavNode {
  /** 一级路由；带 children 而无 to 时标签本身是展开按钮 */
  readonly to?: string;
}

const lt = (zh: string, en: string): LocaleText => ({ 'zh-CN': zh, 'en-US': en });

const leaf = (zh: string, en: string, to: string, icon?: string): NavNode => ({
  key: zh,
  label: lt(zh, en),
  to,
  ...(icon === undefined ? {} : { icon }),
});

const group = (
  zh: string,
  en: string,
  children: readonly NavNode[],
  to?: string,
  icon?: string,
): NavNode => ({
  key: zh,
  label: lt(zh, en),
  ...(to === undefined ? {} : { to }),
  ...(icon === undefined ? {} : { icon }),
  children,
});

const refLeaf = (ref: NavRef, to: string, icon?: string): NavNode => ({
  key: String(ref.id),
  label: ref.label,
  to,
  ...(icon === undefined ? {} : { icon }),
});

const iconLeaf = (ref: NavRef & { readonly icon: string }, to: string): NavNode =>
  refLeaf(ref, to, ref.icon);

const refGroup = (ref: NavRef, children: readonly NavNode[], to?: string): NavNode => ({
  key: String(ref.id),
  label: ref.label,
  ...(to === undefined ? {} : { to }),
  children,
});

const classLeaf = (classId: number, to: string): NavNode =>
  leaf(
    PLAYER_CLASSES.find((entry) => entry.id === classId)?.label['zh-CN'] ?? String(classId),
    PLAYER_CLASSES.find((entry) => entry.id === classId)?.label['en-US'] ?? String(classId),
    to,
    classIconName(classId),
  );

// ---------- 物品 ----------

const invLeaf = (slot: number, to: string): NavNode =>
  leaf(
    INVENTORY_TYPE_NAMES_ZH[slot] ?? String(slot),
    INVENTORY_TYPE_NAMES_EN[slot] ?? String(slot),
    to,
  );

const subclassLeaf = (itemClass: number, subclass: number, icon?: string): NavNode =>
  leaf(
    getItemSubclassName(itemClass, subclass, 'zh-CN') ||
      ITEM_SUBCLASS_NAMES_ZH[itemClass]?.[subclass] ||
      String(subclass),
    getItemSubclassName(itemClass, subclass, 'en-US') ||
      ITEM_SUBCLASS_NAMES_EN[itemClass]?.[subclass] ||
      String(subclass),
    `/items?class=${itemClass}&subclass=${subclass}`,
    icon,
  );

const subclassLeaves = (itemClass: number, subclasses: readonly number[]): NavNode[] =>
  subclasses.map((subclass) => subclassLeaf(itemClass, subclass));

/** 护甲各材质的部位叶子（斗篷归「其他」：它只有布甲材质） */
const ARMOR_SLOTS = [1, 3, 5, 6, 7, 8, 9, 10] as const;

const armorGroup = (subclass: number, zh: string, en: string): NavNode =>
  group(
    zh,
    en,
    ARMOR_SLOTS.map((slot) => invLeaf(slot, `/items?class=4&subclass=${subclass}&slot=${slot}`)),
    `/items?class=4&subclass=${subclass}`,
  );

/** 配方子类 → 专业图标（图标库名） */
const RECIPE_ICONS: Readonly<Record<number, string>> = {
  1: 'trade_leatherworking',
  2: 'trade_tailoring',
  3: 'trade_engineering',
  4: 'trade_blacksmithing',
  5: 'trade_cooking_2',
  6: 'trade_alchemy',
  7: 'spell_holy_sealofsacrifice',
  8: 'trade_engraving',
  9: 'trade_fishing',
  10: 'inv_misc_gem_01',
  11: 'inv_inscription_tradeskill01',
};

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);

const ITEMS_CHILDREN: readonly NavNode[] = [
  group(
    '武器',
    'Weapon',
    [
      leaf('单手', 'One-Hand', '/items?class=2&subclass=15,13,0,4,7'),
      leaf('双手', 'Two-Hand', '/items?class=2&subclass=6,10,1,5,8'),
      leaf('远程', 'Ranged', '/items?class=2&subclass=2,18,3,16,19'),
      leaf('其他', 'Other', '/items?class=2&subclass=20,14'),
    ],
    '/items?class=2',
  ),
  group(
    '护甲',
    'Armor',
    [
      armorGroup(1, '布甲', 'Cloth'),
      armorGroup(2, '皮甲', 'Leather'),
      armorGroup(3, '锁甲', 'Mail'),
      armorGroup(4, '板甲', 'Plate'),
      group('其他', 'Other', [
        leaf('斗篷', 'Cloak', '/items?class=4&slot=16'),
        leaf('副手物品', 'Held in Off-hand', '/items?class=4&slot=23'),
        leaf('盾牌', 'Shield', '/items?class=4&subclass=6'),
        leaf('衬衣', 'Shirt', '/items?class=4&slot=4'),
        leaf('战袍', 'Tabard', '/items?class=4&slot=19'),
      ]),
    ],
    '/items?class=4',
  ),
  group(
    '饰品',
    'Jewelry',
    [
      leaf('项链', 'Neck', '/items?class=4&slot=2'),
      leaf('戒指', 'Finger', '/items?class=4&slot=11'),
      leaf('饰品', 'Trinket', '/items?class=4&slot=12'),
    ],
    '/items?class=4&slot=2,11,12',
  ),
  group(
    '圣物',
    'Relics',
    [7, 8, 9, 10].map((subclass) => subclassLeaf(4, subclass)),
    '/items?class=4&subclass=7,8,9,10',
  ),
  group('容器', 'Bags', subclassLeaves(1, range(0, 8)), '/items?class=1'),
  group('消耗品', 'Consumables', subclassLeaves(0, range(0, 8)), '/items?class=0'),
  group(
    '雕文',
    'Glyphs',
    PLAYER_CLASSES.map((entry) =>
      group(
        entry.label['zh-CN'],
        entry.label['en-US'],
        [
          leaf(
            '大雕文',
            'Major Glyph',
            `/items?class=16&subclass=${entry.id}&glyphType=1`,
            glyphIconName(entry.id, 1),
          ),
          leaf(
            '小雕文',
            'Minor Glyph',
            `/items?class=16&subclass=${entry.id}&glyphType=2`,
            glyphIconName(entry.id, 2),
          ),
        ],
        undefined,
        classIconName(entry.id),
      ),
    ),
    '/items?class=16',
  ),
  group('贸易品', 'Trade Goods', subclassLeaves(7, range(0, 15)), '/items?class=7'),
  group('弹药', 'Ammunition', subclassLeaves(6, [2, 3]), '/items?class=6'),
  group('箭袋', 'Quivers', subclassLeaves(11, [2, 3]), '/items?class=11'),
  group(
    '配方',
    'Recipes',
    range(0, 11).map((subclass) => subclassLeaf(9, subclass, RECIPE_ICONS[subclass])),
    '/items?class=9',
  ),
  group('珠宝', 'Gems', subclassLeaves(3, range(0, 8)), '/items?class=3'),
  group('杂项', 'Miscellaneous', subclassLeaves(15, range(0, 5)), '/items?class=15'),
  leaf('货币', 'Currency', '/items?class=10'),
  leaf('任务物品', 'Quest Items', '/items?class=12'),
  leaf('钥匙', 'Keys', '/items?class=13'),
];

// ---------- 套装 ----------

const ITEM_SETS_CHILDREN: readonly NavNode[] = [
  group(
    '职业',
    'Class',
    PLAYER_CLASSES.map((entry) => classLeaf(entry.id, `/item-sets?class=${entry.id}`)),
  ),
  group(
    '类型',
    'Type',
    ITEM_SET_TYPES.map((setType) => ({
      key: setType,
      label: {
        'zh-CN': getItemSetTypeName(setType, 'zh-CN'),
        'en-US': getItemSetTypeName(setType, 'en-US'),
      },
      to: `/item-sets?setType=${setType}`,
    })),
  ),
];

// ---------- NPC ----------

const NPCS_CHILDREN: readonly NavNode[] = [
  group(
    '生物类型',
    'Creature Type',
    CREATURE_TYPES.map((entry) => refLeaf(entry, `/npcs?type=${entry.id}`)),
  ),
  group(
    '野兽家族',
    'Beast Families',
    CREATURE_FAMILIES.map((entry) => iconLeaf(entry, `/npcs?type=1&family=${entry.id}`)),
    '/npcs?type=1',
  ),
  group('精英类型', 'Rank', [
    leaf('普通', 'Normal', '/npcs?rank=0'),
    leaf('精英', 'Elite', '/npcs?rank=1'),
    leaf('稀有精英', 'Rare Elite', '/npcs?rank=2'),
    leaf('首领', 'Boss', '/npcs?rank=3'),
    leaf('稀有', 'Rare', '/npcs?rank=4'),
  ]),
];

// ---------- 地区 / 任务共用 ----------

const CONTINENT_ZONES: Readonly<Record<number, readonly NavRef[]>> = {
  0: EASTERN_KINGDOM_ZONES,
  1: KALIMDOR_ZONES,
  530: OUTLAND_ZONES,
  571: NORTHREND_ZONES,
};

const DUNGEONS_BY_EXPANSION = [CLASSIC_DUNGEONS, TBC_DUNGEONS, WOTLK_DUNGEONS] as const;
const RAIDS_BY_EXPANSION = [CLASSIC_RAIDS, TBC_RAIDS, WOTLK_RAIDS] as const;

const expansionLabel = (expansion: number): LocaleText => ({
  'zh-CN': EXPANSION_NAMES_ZH[expansion] ?? String(expansion),
  'en-US': EXPANSION_NAMES_EN[expansion] ?? String(expansion),
});

const zoneLeaf = (entry: NavRef): NavNode => refLeaf(entry, entityDetailPath('zone', entry.id));
const questZoneLeaf = (entry: NavRef): NavNode => refLeaf(entry, `/quests?zoneId=${entry.id}`);
const questDungeonLeaf = (entry: NavRef): NavNode =>
  ZONES_WITHOUT_QUESTS.has(entry.id) ? leaf('', '', '') : questZoneLeaf(entry);

const continentGroups = (
  leafOf: (entry: NavRef) => NavNode,
  headerTo?: (continentId: number) => string,
): NavNode[] =>
  CONTINENTS.map((continent) =>
    refGroup(
      continent,
      (CONTINENT_ZONES[continent.id] ?? []).map(leafOf),
      headerTo?.(continent.id),
    ),
  );

const instanceGroups = (
  zonesByExpansion: readonly (readonly NavRef[])[],
  leafOf: (entry: NavRef) => NavNode,
  headerTo?: (expansion: number) => string,
): NavNode[] =>
  zonesByExpansion.map((zones, expansion) =>
    group(
      expansionLabel(expansion)['zh-CN'],
      expansionLabel(expansion)['en-US'],
      zones
        .filter((entry) => leafOf !== questDungeonLeaf || !ZONES_WITHOUT_QUESTS.has(entry.id))
        .map(leafOf),
      headerTo?.(expansion),
    ),
  );

// ---------- 地区 ----------

const ZONES_CHILDREN: readonly NavNode[] = [
  group(
    '区域类型',
    'Zone Type',
    ZONE_TYPES.map((zoneType) => ({
      key: zoneType,
      label: { 'zh-CN': ZONE_TYPE_NAMES_ZH[zoneType], 'en-US': ZONE_TYPE_NAMES_EN[zoneType] },
      to: `/zones?type=${zoneType}`,
    })),
  ),
  group(
    '大陆',
    'Continents',
    continentGroups(zoneLeaf, (continentId) => `/zones?mapId=${continentId}&topOnly=true`),
  ),
  group(
    '地下城',
    'Dungeons',
    instanceGroups(
      DUNGEONS_BY_EXPANSION,
      zoneLeaf,
      (expansion) => `/zones?type=dungeon&expansion=${expansion}`,
    ),
  ),
  group(
    '团队副本',
    'Raids',
    instanceGroups(
      RAIDS_BY_EXPANSION,
      zoneLeaf,
      (expansion) => `/zones?type=raid&expansion=${expansion}`,
    ),
  ),
  group('战场', 'Battlegrounds', BATTLEGROUNDS.map(zoneLeaf)),
  group('竞技场', 'Arenas', ARENAS.map(zoneLeaf)),
];

// ---------- 道具（物体） ----------

const OBJECTS_CHILDREN: readonly NavNode[] = [
  group(
    '容器',
    'Containers',
    [
      leaf('宝箱', 'Chests', '/objects?type=3&reqSkillId=0'),
      leaf('提箱', 'Lockboxes', '/objects?type=3&reqSkillId=633'),
      leaf('钓鱼池', 'Fishing Pools', '/objects?type=25'),
    ],
    '/objects?type=3',
  ),
  group('采集点', 'Gather Nodes', [
    leaf('草药', 'Herbs', '/objects?reqSkillId=182'),
    leaf('矿脉', 'Ore Nodes', '/objects?reqSkillId=186'),
  ]),
  group('其他', 'Other', [
    leaf('任务物体', 'Quest Objects', '/objects?type=2'),
    leaf('交互物件', 'Interactables', '/objects?type=10'),
    leaf('集合石', 'Meeting Stones', '/objects?type=23'),
  ]),
];

// ---------- 任务 ----------

/** 等级段对标 nfuwow 任务顶栏 */
const QUEST_LEVEL_BANDS: readonly (readonly [zh: string, en: string, query: string])[] = [
  ['1 - 20 级', 'Level 1 - 20', 'minQuestLevel=0&maxQuestLevel=20'],
  ['21 - 40 级', 'Level 21 - 40', 'minQuestLevel=21&maxQuestLevel=40'],
  ['41 - 60 级', 'Level 41 - 60', 'minQuestLevel=41&maxQuestLevel=60'],
  ['61 - 70 级', 'Level 61 - 70', 'minQuestLevel=61&maxQuestLevel=70'],
  ['71 - 80 级', 'Level 71 - 80', 'minQuestLevel=71&maxQuestLevel=80'],
];

const QUEST_WINTERGRASP_ID = 4197;

const QUESTS_CHILDREN: readonly NavNode[] = [
  group('大陆', 'Continents', continentGroups(questZoneLeaf)),
  group('地下城', 'Dungeons', instanceGroups(DUNGEONS_BY_EXPANSION, questDungeonLeaf)),
  group('团队副本', 'Raids', instanceGroups(RAIDS_BY_EXPANSION, questDungeonLeaf)),
  group('战场', 'Battlegrounds', [
    ...BATTLEGROUNDS.map(questZoneLeaf),
    ...NORTHREND_ZONES.filter((entry) => entry.id === QUEST_WINTERGRASP_ID).map(questZoneLeaf),
  ]),
  group(
    '职业',
    'Class',
    QUEST_CLASS_SORTS.map((entry) => refLeaf(entry, `/quests?category=${entry.id}`)),
  ),
  group(
    '专业',
    'Profession',
    QUEST_PROFESSION_SORTS.map((entry) => refLeaf(entry, `/quests?category=${entry.id}`)),
  ),
  group(
    '世界事件',
    'World Events',
    QUEST_EVENT_SORTS.map((entry) => refLeaf(entry, `/quests?category=${entry.id}`)),
  ),
  group(
    '杂项',
    'Miscellaneous',
    QUEST_MISC_SORTS.map((entry) => refLeaf(entry, `/quests?category=${entry.id}`)),
  ),
  group('阵营', 'Faction', [
    leaf('联盟任务', 'Alliance', '/quests?side=1'),
    leaf('部落任务', 'Horde', '/quests?side=2'),
    leaf('双方任务', 'Both', '/quests?side=3'),
  ]),
  group(
    '等级',
    'Level',
    QUEST_LEVEL_BANDS.map(([zh, en, query]) => leaf(zh, en, `/quests?${query}`)),
  ),
];

// ---------- 法术 ----------

/** 天赋法术只挂在三条天赋树技能线上（符文熔铸没有天赋法术） */
const RUNEFORGING_LINE_ID = 776;

const specColumns = (category: number, talentsOnly: boolean): NavNode[] =>
  PLAYER_CLASSES.map((entry) => {
    const mask = classIdMask(entry.id);
    return group(
      entry.label['zh-CN'],
      entry.label['en-US'],
      (SPEC_LINES[entry.id] ?? [])
        .filter((line) => !talentsOnly || line.id !== RUNEFORGING_LINE_ID)
        .map((line) => iconLeaf(line, `/spells?category=${category}&skillLineId=${line.id}`)),
      `/spells?category=${category}&class=${mask}`,
      classIconName(entry.id),
    );
  });

const SPELLS_CHILDREN: readonly NavNode[] = [
  group('职业技能', 'Class Abilities', specColumns(1, false)),
  group('天赋', 'Talents', specColumns(2, true)),
  group(
    '雕文',
    'Glyphs',
    PLAYER_CLASSES.map((entry) => {
      const mask = classIdMask(entry.id);
      return group(
        entry.label['zh-CN'],
        entry.label['en-US'],
        [
          leaf(
            '大雕文',
            'Major Glyphs',
            `/spells?category=9&class=${mask}&glyphType=1`,
            glyphIconName(entry.id, 1),
          ),
          leaf(
            '小雕文',
            'Minor Glyphs',
            `/spells?category=9&class=${mask}&glyphType=2`,
            glyphIconName(entry.id, 2),
          ),
        ],
        undefined,
        classIconName(entry.id),
      );
    }),
  ),
  group('宠物能力', 'Pet Abilities', [
    group(
      '猎人宠物',
      'Hunter Pets',
      HUNTER_PET_LINES.map((line) => iconLeaf(line, `/spells?category=1&skillLineId=${line.id}`)),
    ),
    group(
      '术士宠物',
      'Warlock Pets',
      WARLOCK_PET_LINES.map((line) => refLeaf(line, `/spells?category=1&skillLineId=${line.id}`)),
    ),
    group(
      '死亡骑士',
      'Death Knight',
      DK_PET_LINES.map((line) => refLeaf(line, `/spells?category=1&skillLineId=${line.id}`)),
    ),
  ]),
  // 护甲精通 / 武器技能 / 语言的法术全部带 EXCLUDE_FOR_LISTVIEW（列表恒空），叶子改指专业字典
  group('精通', 'Mastery', [
    leaf('护甲精通', 'Armor Mastery', '/skills?category=8'),
    leaf('武器技能', 'Weapon Skills', '/skills?category=6'),
    leaf('语言', 'Languages', '/skills?category=10'),
  ]),
  group(
    '种族特性',
    'Racial Traits',
    RACIAL_LINES.map((entry) => refLeaf(entry, `/spells?category=4&skillLineId=${entry.id}`)),
  ),
  group(
    '专业',
    'Professions',
    PROFESSION_LINES.map((line) => iconLeaf(line, `/spells?category=3&skillLineId=${line.id}`)),
  ),
  group(
    '辅助专业',
    'Secondary Professions',
    SECONDARY_LINES.map((line) => iconLeaf(line, `/spells?category=4&skillLineId=${line.id}`)),
  ),
  group(
    '坐骑',
    'Mounts',
    [
      leaf('地面坐骑', 'Ground Mounts', '/mounts?type=ground'),
      leaf('飞行坐骑', 'Flying Mounts', '/mounts?type=flying'),
    ],
    '/spells?category=8',
  ),
];

// ---------- 专业（技能） ----------

const SKILL_CATEGORY_NAMES: Readonly<Record<number, LocaleText>> = {
  11: lt('专业', 'Professions'),
  9: lt('辅助技能', 'Secondary Skills'),
  8: lt('护甲精通', 'Armor Mastery'),
  10: lt('语言', 'Languages'),
  6: lt('武器技能', 'Weapon Skills'),
  7: lt('职业技能', 'Class Skills'),
};

const SKILLS_CHILDREN: readonly NavNode[] = [
  group(
    '技能分类',
    'Skill Categories',
    Object.entries(SKILL_CATEGORY_NAMES).map(([categoryId, label]) => ({
      key: categoryId,
      label,
      to: `/skills?category=${categoryId}`,
    })),
  ),
  group(
    '专业',
    'Professions',
    PROFESSION_LINES.map((line) => iconLeaf(line, entityDetailPath('skill', line.id))),
    '/skills?category=11',
  ),
  group(
    '辅助技能',
    'Secondary Skills',
    SECONDARY_LINES.map((line) => iconLeaf(line, entityDetailPath('skill', line.id))),
    '/skills?category=9',
  ),
];

// ---------- 阵营 / 成就 ----------

const FACTIONS_CHILDREN: readonly NavNode[] = [
  group(
    '资料片',
    'Expansions',
    FACTION_PARENTS.map((entry) => refLeaf(entry, `/factions?parentFactionId=${entry.id}`)),
  ),
];

const achievementLeaves = (
  category: NavRef & { readonly children?: readonly NavRef[] },
): NavNode[] =>
  (category.children ?? []).map((child) => refLeaf(child, `/achievements?category=${child.id}`));

const ACHIEVEMENTS_CHILDREN: readonly NavNode[] = ACHIEVEMENT_CATEGORIES.map((category) =>
  category.children !== undefined && category.children.length > 0
    ? refGroup(category, achievementLeaves(category), `/achievements?category=${category.id}`)
    : refLeaf(category, `/achievements?category=${category.id}`),
);

// ---------- 更多 ----------

const MORE_CHILDREN: readonly NavNode[] = [
  leaf('事件', 'Events', '/events'),
  leaf('头衔', 'Titles', '/titles'),
  leaf('货币', 'Currencies', '/currencies'),
];

/** 顶栏导航，顺序即展示顺序；「更多」没有一级页面，标签本身即展开按钮 */
const NAV_ENTRIES: readonly NavEntry[] = [
  { key: 'items', label: lt('物品', 'Items'), to: '/items', children: ITEMS_CHILDREN },
  {
    key: 'item-sets',
    label: lt('套装', 'Item Sets'),
    to: '/item-sets',
    children: ITEM_SETS_CHILDREN,
  },
  { key: 'npcs', label: lt('NPC', 'NPCs'), to: '/npcs', children: NPCS_CHILDREN },
  { key: 'zones', label: lt('地区', 'Zones'), to: '/zones', children: ZONES_CHILDREN },
  { key: 'objects', label: lt('道具', 'Objects'), to: '/objects', children: OBJECTS_CHILDREN },
  { key: 'quests', label: lt('任务', 'Quests'), to: '/quests', children: QUESTS_CHILDREN },
  { key: 'spells', label: lt('法术', 'Spells'), to: '/spells', children: SPELLS_CHILDREN },
  { key: 'skills', label: lt('专业', 'Professions'), to: '/skills', children: SKILLS_CHILDREN },
  { key: 'factions', label: lt('阵营', 'Factions'), to: '/factions', children: FACTIONS_CHILDREN },
  {
    key: 'achievements',
    label: lt('成就', 'Achievements'),
    to: '/achievements',
    children: ACHIEVEMENTS_CHILDREN,
  },
  { key: 'mounts', label: lt('坐骑', 'Mounts'), to: '/mounts' },
  { key: 'more', label: lt('更多', 'More'), children: MORE_CHILDREN },
];

export function getNavEntries(): readonly NavEntry[] {
  return NAV_ENTRIES;
}

export interface SiteSection {
  readonly key: string;
  readonly label: LocaleText;
  readonly description: LocaleText;
  /** 分区卡图标（资产库 `${VITE_ASSET_BASE_URL}/icons/<icon>.webp`，名字必须在图标库里存在） */
  readonly icon: string;
  /** 未上线分区没有路由，首页灰显为「待上线」 */
  readonly to?: string;
  /** 对应 /api/v1/site 的 stats 键；未上线分区没有计数 */
  readonly statKey?:
    | 'items'
    | 'npcs'
    | 'zones'
    | 'objects'
    | 'quests'
    | 'spells'
    | 'mounts'
    | 'itemSets'
    | 'achievements'
    | 'factions'
    | 'skills'
    | 'events'
    | 'titles'
    | 'currencies';
}

/** 首页资料库分区入口，顺序即展示顺序 */
export const SITE_SECTIONS: readonly SiteSection[] = [
  {
    key: 'items',
    icon: 'inv_misc_bag_08',
    label: { 'zh-CN': '物品', 'en-US': 'Items' },
    description: {
      'zh-CN': '装备、消耗品与掉落来源',
      'en-US': 'Gear, consumables and drop sources',
    },
    to: '/items',
    statKey: 'items',
  },
  {
    key: 'npcs',
    icon: 'achievement_boss_lichking',
    label: { 'zh-CN': 'NPC', 'en-US': 'NPCs' },
    description: { 'zh-CN': '首领、精英与刷新点', 'en-US': 'Bosses, elites and spawns' },
    to: '/npcs',
    statKey: 'npcs',
  },
  {
    key: 'zones',
    icon: 'inv_misc_map_01',
    label: { 'zh-CN': '区域', 'en-US': 'Zones' },
    description: { 'zh-CN': '地图、区域与副本', 'en-US': 'Maps, zones and dungeons' },
    to: '/zones',
    statKey: 'zones',
  },
  {
    key: 'objects',
    icon: 'inv_box_03',
    label: { 'zh-CN': '物体', 'en-US': 'Objects' },
    description: {
      'zh-CN': '宝箱、采集点与交互物件',
      'en-US': 'Chests, gather nodes and interactables',
    },
    to: '/objects',
    statKey: 'objects',
  },
  {
    key: 'quests',
    icon: 'inv_scroll_03',
    label: { 'zh-CN': '任务', 'en-US': 'Quests' },
    description: {
      'zh-CN': '任务链、奖励与前置',
      'en-US': 'Quest chains, rewards and prerequisites',
    },
    to: '/quests',
    statKey: 'quests',
  },
  {
    key: 'spells',
    icon: 'spell_fire_flamebolt',
    label: { 'zh-CN': '法术', 'en-US': 'Spells' },
    description: { 'zh-CN': '技能、天赋与增益', 'en-US': 'Abilities, talents and buffs' },
    to: '/spells',
    statKey: 'spells',
  },
  {
    key: 'mounts',
    icon: 'ability_mount_whitedirewolf',
    label: { 'zh-CN': '坐骑', 'en-US': 'Mounts' },
    description: { 'zh-CN': '坐骑与获取方式', 'en-US': 'Mounts and how to obtain them' },
    to: '/mounts',
    statKey: 'mounts',
  },
  {
    key: 'item-sets',
    icon: 'inv_chest_plate01',
    label: { 'zh-CN': '套装', 'en-US': 'Item Sets' },
    description: { 'zh-CN': '套装效果与部件', 'en-US': 'Set bonuses and pieces' },
    to: '/item-sets',
    statKey: 'itemSets',
  },
  {
    key: 'achievements',
    icon: 'achievement_general',
    label: { 'zh-CN': '成就', 'en-US': 'Achievements' },
    description: { 'zh-CN': '分类树、标准与奖励', 'en-US': 'Categories, criteria and rewards' },
    to: '/achievements',
    statKey: 'achievements',
  },
  {
    key: 'factions',
    icon: 'achievement_reputation_01',
    label: { 'zh-CN': '阵营', 'en-US': 'Factions' },
    description: { 'zh-CN': '声望阵营与初始声望', 'en-US': 'Reputation factions and base rep' },
    to: '/factions',
    statKey: 'factions',
  },
  {
    key: 'skills',
    icon: 'trade_mining',
    label: { 'zh-CN': '专业', 'en-US': 'Professions' },
    description: { 'zh-CN': '专业技能与武器技能', 'en-US': 'Professions and weapon skills' },
    to: '/skills',
    statKey: 'skills',
  },
  {
    key: 'events',
    icon: 'achievement_worldevent_lunar',
    label: { 'zh-CN': '事件', 'en-US': 'Events' },
    description: { 'zh-CN': '节日与世界事件排期', 'en-US': 'Holiday and world event schedules' },
    to: '/events',
    statKey: 'events',
  },
  {
    key: 'titles',
    icon: 'ability_pvp_gladiatormedallion',
    label: { 'zh-CN': '头衔', 'en-US': 'Titles' },
    description: { 'zh-CN': '称号与获得条件', 'en-US': 'Titles and how to earn them' },
    to: '/titles',
    statKey: 'titles',
  },
  {
    key: 'currencies',
    icon: 'inv_misc_coin_02',
    label: { 'zh-CN': '货币', 'en-US': 'Currencies' },
    description: { 'zh-CN': '徽记、点数与代币', 'en-US': 'Emblems, points and tokens' },
    to: '/currencies',
    statKey: 'currencies',
  },
];

export interface PopularSearch {
  readonly label: string;
  readonly q: string;
}

/** 检索表目前只有中文名，英文界面下热门搜索也用中文关键词（待 enUS DBC 回填后再双语化） */
export const POPULAR_SEARCHES: readonly PopularSearch[] = [
  { label: '影之哀伤', q: '影之哀伤' },
  { label: '辛达苟萨', q: '辛达苟萨' },
  { label: '麦格尼·铜须', q: '麦格尼' },
];
