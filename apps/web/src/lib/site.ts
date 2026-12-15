import { CREATURE_RANK_NAMES_ZH, ITEM_CLASS_NAMES_ZH } from '@acore-wowdb/shared';

export const SITE_NAME_ZH = '老克塔数据库';
export const SITE_NAME_EN = 'LoktaDB';
export const SITE_NAME = `${SITE_NAME_ZH} · ${SITE_NAME_EN}`;
export const SITE_TAGLINE = 'AzerothCore 3.3.5a 怀旧服数据库';
export const SITE_LOGO_HREF = '/favicon.svg';
export const SITE_COPYRIGHT = '© 2026 lokta.cn';
export const SITE_DISCLAIMER =
  '非官方粉丝数据库，与 Blizzard Entertainment 无关；World of Warcraft 及相关资料版权归 Blizzard Entertainment 所有。';

export interface NavChild {
  readonly label: string;
  readonly to: string;
}

export interface NavEntry {
  readonly key: string;
  readonly label: string;
  /** 一级路由；省略表示分区尚未上线（灰显） */
  readonly to?: string;
  /** 子菜单：有则一级旁出现展开按钮，悬停 / 点击均展开 */
  readonly children?: readonly NavChild[];
  /** 靠近右缘的菜单向下拉右对齐，避免窄屏溢出视口 */
  readonly align?: 'left' | 'right';
}

const itemClassLink = (itemClass: number): NavChild => ({
  label: ITEM_CLASS_NAMES_ZH[itemClass] ?? String(itemClass),
  to: `/items?class=${itemClass}`,
});

/** 精英类型菜单顺序对标 nfuwow：普通 / 精英 / 稀有精英 / 首领 / 稀有 */
const rankLink = (rank: number): NavChild => ({
  label: CREATURE_RANK_NAMES_ZH[rank] ?? String(rank),
  to: `/npcs?rank=${rank}`,
});

/** 顶栏导航，顺序即展示顺序；未上线分区待对应阶段点亮 */
export const NAV_ENTRIES: readonly NavEntry[] = [
  {
    key: 'items',
    label: '物品',
    to: '/items',
    children: [2, 4, 1, 0, 16, 7, 6, 11, 9, 3, 15, 10, 12, 13].map(itemClassLink),
  },
  {
    key: 'npcs',
    label: 'NPC',
    to: '/npcs',
    align: 'right',
    children: [0, 1, 2, 3, 4].map(rankLink),
  },
];

export interface SiteSection {
  readonly key: string;
  readonly label: string;
  readonly description: string;
  /** 未上线分区没有路由，首页灰显为「待上线」 */
  readonly to?: string;
  /** 对应 /api/v1/site 的 stats 键；未上线分区没有计数 */
  readonly statKey?: 'items' | 'npcs';
}

/** 首页资料库分区入口，顺序即展示顺序 */
export const SITE_SECTIONS: readonly SiteSection[] = [
  {
    key: 'items',
    label: '物品',
    description: '装备、消耗品与掉落来源',
    to: '/items',
    statKey: 'items',
  },
  { key: 'npcs', label: 'NPC', description: '首领、精英与刷新点', to: '/npcs', statKey: 'npcs' },
  { key: 'quests', label: '任务', description: '任务链、奖励与前置' },
  { key: 'spells', label: '法术', description: '技能、天赋与增益' },
  { key: 'mounts', label: '坐骑', description: '坐骑与获取方式' },
  { key: 'objects', label: '物体', description: '宝箱、采集点与交互物件' },
  { key: 'zones', label: '区域', description: '地图、区域与副本' },
  { key: 'sets', label: '套装', description: '套装效果与部件' },
];

export interface PopularSearch {
  readonly label: string;
  readonly q: string;
}

export const POPULAR_SEARCHES: readonly PopularSearch[] = [
  { label: '影之哀伤', q: '影之哀伤' },
  { label: '辛达苟萨', q: '辛达苟萨' },
  { label: '麦格尼·铜须', q: '麦格尼' },
];
