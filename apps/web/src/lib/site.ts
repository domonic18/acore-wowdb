import type { LocaleText } from '@acore-wowdb/shared';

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
