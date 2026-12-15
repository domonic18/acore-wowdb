import {
  BONDING_NAMES_ZH,
  INVENTORY_TYPE_NAMES_ZH,
  ITEM_CLASS_NAMES_ZH,
  ITEM_SUBCLASS_NAMES_ZH,
  RACE_MASK_ALLIANCE,
  RACE_MASK_HORDE,
  STAT_TYPE_NAMES_ZH,
  type ItemSide,
} from '../constants/game.js';

/**
 * 物品阵营归属：不限（0 / -1 / 不含任何玩家种族位）与双方都可用的归 both，
 * 否则按允许位里出现的是联盟还是部落种族判定。
 */
export function getItemSide(raceMask: number): ItemSide {
  const mask = raceMask < 0 ? 0xffffffff : raceMask >>> 0;
  const alliance = (mask & RACE_MASK_ALLIANCE) !== 0;
  const horde = (mask & RACE_MASK_HORDE) !== 0;
  if (alliance === horde) return 'both';
  return alliance ? 'alliance' : 'horde';
}

export function getItemClassNameZh(itemClass: number): string {
  return ITEM_CLASS_NAMES_ZH[itemClass] ?? '';
}

export function getInventoryTypeNameZh(inventoryType: number): string {
  return INVENTORY_TYPE_NAMES_ZH[inventoryType] ?? '';
}

export function getBondingNameZh(bonding: number): string {
  return BONDING_NAMES_ZH[bonding] ?? '';
}

export function getStatTypeNameZh(statType: number): string {
  return STAT_TYPE_NAMES_ZH[statType] ?? '';
}

/** 武器子类 1 / 5 / 8 是斧 / 锤 / 剑的双手变体，0 / 4 / 7 为单手 */
const TWO_HAND_WEAPON_SUBCLASSES = new Set([1, 5, 8]);
const ONE_HAND_WEAPON_SUBCLASSES = new Set([0, 4, 7]);
/** 仅斧 / 锤 / 剑需要单双手前缀，弓 / 匕首 / 法杖等子类名自带语义 */
const HAND_PREFIXED_WEAPON_SUBCLASSES = new Set([0, 1, 4, 5, 7, 8]);

const WEAPON_HAND_BY_SLOT: Readonly<Record<number, string>> = {
  13: '单手',
  17: '双手',
  21: '主手',
  22: '副手',
};

/** 持握方式优先取装备槽位（inventory_type 13 / 17 / 21 / 22），槽位缺失时回退到子类隐含的单双手 */
function getWeaponHand(itemSubclass: number, inventoryType: number): string {
  const fromSlot = WEAPON_HAND_BY_SLOT[inventoryType];
  if (fromSlot) return fromSlot;
  if (TWO_HAND_WEAPON_SUBCLASSES.has(itemSubclass)) return '双手';
  if (ONE_HAND_WEAPON_SUBCLASSES.has(itemSubclass)) return '单手';
  return '';
}

/** 子类的筛选面板文案：武器补齐单手 / 双手前缀，其余直接取表 */
export function getItemSubclassNameZh(itemClass: number, itemSubclass: number): string {
  const base = ITEM_SUBCLASS_NAMES_ZH[itemClass]?.[itemSubclass] ?? '';
  if (itemClass !== 2 || !base || !HAND_PREFIXED_WEAPON_SUBCLASSES.has(itemSubclass)) {
    return base;
  }
  const hand = getWeaponHand(itemSubclass, 0);
  return hand ? `${hand}${base}` : base;
}

/** 护甲子类 1–4（布 / 皮 / 锁 / 板）需要带槽位前缀，其余（盾牌 / 圣契 / 魔印…）自带语义 */
const ARMOR_MATERIAL_SUBCLASSES = new Set([1, 2, 3, 4]);

/**
 * 列表 / 搜索 / Tooltip 的副标题（对标 AoWoW subtext）：
 * 武器「双手斧」「主手剑」、护甲「头部 板甲」「长袍 布甲」、杂项护甲取槽位「颈部」，其余取子类名。
 */
export function getItemSubTextZh(
  itemClass: number,
  itemSubclass: number,
  inventoryType: number,
): string {
  if (itemClass === 2) {
    const base = ITEM_SUBCLASS_NAMES_ZH[2]?.[itemSubclass] ?? '';
    if (!base || !HAND_PREFIXED_WEAPON_SUBCLASSES.has(itemSubclass)) return base;
    const hand = getWeaponHand(itemSubclass, inventoryType);
    return hand ? `${hand}${base}` : base;
  }

  if (itemClass === 4) {
    const material = ITEM_SUBCLASS_NAMES_ZH[4]?.[itemSubclass] ?? '';
    const slot = INVENTORY_TYPE_NAMES_ZH[inventoryType] ?? '';
    if (ARMOR_MATERIAL_SUBCLASSES.has(itemSubclass)) {
      return slot ? `${slot} ${material}` : material;
    }
    // 杂项护甲（项链 / 戒指 / 饰品 / 披风）子类名无意义，只显示槽位
    return itemSubclass === 0 ? slot : material || slot;
  }

  return ITEM_SUBCLASS_NAMES_ZH[itemClass]?.[itemSubclass] ?? '';
}

/** 胸部筛选需同时命中胸甲（5）与长袍（20），其余槽位 1:1 匹配 */
export function expandSlotFilter(inventoryType: number): number[] {
  return inventoryType === 5 ? [5, 20] : [inventoryType];
}
