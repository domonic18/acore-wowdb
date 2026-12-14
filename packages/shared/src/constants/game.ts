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
