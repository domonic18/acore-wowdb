import {
  CREATURE_RANK_NAMES_EN,
  CREATURE_RANK_NAMES_ZH,
  GAMEOBJECT_TYPE_NAMES_EN,
  GAMEOBJECT_TYPE_NAMES_ZH,
  getSpellCategoryName,
  getItemSetTypeName,
  ITEM_CLASS_NAMES_EN,
  ITEM_CLASS_NAMES_ZH,
  ITEM_SET_TYPES,
  SPELL_CATEGORY_TYPES,
  ZONE_TYPE_NAMES_EN,
  ZONE_TYPE_NAMES_ZH,
  ZONE_TYPES,
  type Locale,
  type LocaleText,
} from '@acore-wowdb/shared';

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

export interface NavChild {
  readonly label: string;
  readonly to: string;
}

export interface NavEntry {
  readonly key: string;
  readonly label: LocaleText;
  /** 一级路由；省略表示分区尚未上线（灰显）；带 children 而无 to 时标签本身是展开按钮 */
  readonly to?: string;
  /** 子菜单：有则一级旁出现展开按钮，悬停 / 点击均展开 */
  readonly children?: readonly NavChild[];
  /** 靠近右缘的菜单向下拉右对齐，避免窄屏溢出视口 */
  readonly align?: 'left' | 'right';
}

const itemClassLink = (locale: Locale, itemClass: number): NavChild => ({
  label:
    (locale === 'en-US' ? ITEM_CLASS_NAMES_EN : ITEM_CLASS_NAMES_ZH)[itemClass] ??
    String(itemClass),
  to: `/items?class=${itemClass}`,
});

/** 精英类型菜单顺序对标 nfuwow：普通 / 精英 / 稀有精英 / 首领 / 稀有 */
const rankLink = (locale: Locale, rank: number): NavChild => ({
  label:
    (locale === 'en-US' ? CREATURE_RANK_NAMES_EN : CREATURE_RANK_NAMES_ZH)[rank] ?? String(rank),
  to: `/npcs?rank=${rank}`,
});

const zoneTypeLink = (zoneType: (typeof ZONE_TYPES)[number], locale: Locale): NavChild => ({
  label:
    (locale === 'en-US' ? ZONE_TYPE_NAMES_EN : ZONE_TYPE_NAMES_ZH)[zoneType] ?? String(zoneType),
  to: `/zones?type=${zoneType}`,
});

/** 物体子菜单只列玩家会查的类型，全集（36 种）走列表页筛选 */
const OBJECT_NAV_TYPES = [3, 25, 17, 19, 23, 10, 0, 5] as const;

const objectTypeLink = (objectType: number, locale: Locale): NavChild => ({
  label:
    (locale === 'en-US' ? GAMEOBJECT_TYPE_NAMES_EN : GAMEOBJECT_TYPE_NAMES_ZH)[objectType] ??
    String(objectType),
  to: `/objects?type=${objectType}`,
});

/** 任务子菜单：阵营 + 等级段（对标 nfuwow 任务顶栏） */
const QUEST_NAV_CHILDREN: readonly (readonly [zh: string, en: string, query: string])[] = [
  ['联盟任务', 'Alliance', 'side=1'],
  ['部落任务', 'Horde', 'side=2'],
  ['双方任务', 'Both', 'side=3'],
  ['1 - 20 级', 'Level 1 - 20', 'minQuestLevel=0&maxQuestLevel=20'],
  ['21 - 40 级', 'Level 21 - 40', 'minQuestLevel=21&maxQuestLevel=40'],
  ['41 - 60 级', 'Level 41 - 60', 'minQuestLevel=41&maxQuestLevel=60'],
  ['61 - 70 级', 'Level 61 - 70', 'minQuestLevel=61&maxQuestLevel=70'],
  ['71 - 80 级', 'Level 71 - 80', 'minQuestLevel=71&maxQuestLevel=80'],
];

const questNavChildren = (locale: Locale): NavChild[] =>
  QUEST_NAV_CHILDREN.map(([zh, en, query]) => ({
    label: locale === 'en-US' ? en : zh,
    to: `/quests?${query}`,
  }));

const spellCategoryLink = (
  category: (typeof SPELL_CATEGORY_TYPES)[number],
  locale: Locale,
): NavChild => ({
  label: getSpellCategoryName(category, locale) || String(category),
  to: `/spells?category=${category}`,
});

/** 事件 / 头衔 / 货币 / 声音三级页面收进「更多」下拉，不各占一个顶栏位 */
const MORE_NAV_CHILDREN: readonly (readonly [zh: string, en: string, to: string])[] = [
  ['事件', 'Events', '/events'],
  ['头衔', 'Titles', '/titles'],
  ['货币', 'Currencies', '/currencies'],
  ['声音', 'Sounds', '/sounds'],
];

const moreNavChildren = (locale: Locale): NavChild[] =>
  MORE_NAV_CHILDREN.map(([zh, en, to]) => ({ label: locale === 'en-US' ? en : zh, to }));

/** 顶栏导航，顺序即展示顺序；「更多」没有一级页面，标签本身即展开按钮 */
export function getNavEntries(locale: Locale): readonly NavEntry[] {
  return [
    {
      key: 'items',
      label: { 'zh-CN': '物品', 'en-US': 'Items' },
      to: '/items',
      children: [2, 4, 1, 0, 16, 7, 6, 11, 9, 3, 15, 10, 12, 13].map((itemClass) =>
        itemClassLink(locale, itemClass),
      ),
    },
    {
      key: 'item-sets',
      label: { 'zh-CN': '套装', 'en-US': 'Item Sets' },
      to: '/item-sets',
      children: ITEM_SET_TYPES.map((setType) => ({
        label: getItemSetTypeName(setType, locale),
        to: `/item-sets?setType=${setType}`,
      })),
    },
    {
      key: 'npcs',
      label: { 'zh-CN': 'NPC', 'en-US': 'NPCs' },
      to: '/npcs',
      align: 'right',
      children: [0, 1, 2, 3, 4].map((rank) => rankLink(locale, rank)),
    },
    {
      key: 'zones',
      label: { 'zh-CN': '地区', 'en-US': 'Zones' },
      to: '/zones',
      align: 'right',
      children: ZONE_TYPES.map((zoneType) => zoneTypeLink(zoneType, locale)),
    },
    {
      key: 'objects',
      label: { 'zh-CN': '道具', 'en-US': 'Objects' },
      to: '/objects',
      align: 'right',
      children: OBJECT_NAV_TYPES.map((objectType) => objectTypeLink(objectType, locale)),
    },
    {
      key: 'quests',
      label: { 'zh-CN': '任务', 'en-US': 'Quests' },
      to: '/quests',
      align: 'right',
      children: questNavChildren(locale),
    },
    {
      key: 'spells',
      label: { 'zh-CN': '法术', 'en-US': 'Spells' },
      to: '/spells',
      align: 'right',
      children: SPELL_CATEGORY_TYPES.map((category) => spellCategoryLink(category, locale)),
    },
    {
      key: 'skills',
      label: { 'zh-CN': '专业', 'en-US': 'Professions' },
      to: '/skills',
    },
    {
      key: 'factions',
      label: { 'zh-CN': '阵营', 'en-US': 'Factions' },
      to: '/factions',
    },
    {
      key: 'achievements',
      label: { 'zh-CN': '成就', 'en-US': 'Achievements' },
      to: '/achievements',
    },
    {
      key: 'mounts',
      label: { 'zh-CN': '坐骑', 'en-US': 'Mounts' },
      to: '/mounts',
    },
    {
      key: 'more',
      label: { 'zh-CN': '更多', 'en-US': 'More' },
      align: 'right',
      children: moreNavChildren(locale),
    },
  ];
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
