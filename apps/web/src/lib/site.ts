export const SITE_NAME_ZH = '洛卡数据库';
export const SITE_NAME_EN = 'LoktaDB';
export const SITE_NAME = `${SITE_NAME_ZH} · ${SITE_NAME_EN}`;
export const SITE_TAGLINE = 'AzerothCore 3.3.5a 怀旧服数据库';
export const SITE_LOGO_HREF = '/favicon.svg';
export const SITE_COPYRIGHT = '© 2026 lokta.cn';
export const SITE_DISCLAIMER =
  '非官方粉丝数据库，与 Blizzard Entertainment 无关；World of Warcraft 及相关资料版权归 Blizzard Entertainment 所有。';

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
