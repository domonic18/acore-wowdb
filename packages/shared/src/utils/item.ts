import { type Locale } from '../constants/locale.js';
import {
  BONDING_NAMES_EN,
  BONDING_NAMES_ZH,
  INVENTORY_TYPE_NAMES_EN,
  INVENTORY_TYPE_NAMES_ZH,
  ITEM_CLASS_NAMES_EN,
  ITEM_CLASS_NAMES_ZH,
  ITEM_SET_TYPE_NAMES_EN,
  ITEM_SET_TYPE_NAMES_ZH,
  ITEM_SUBCLASS_NAMES_EN,
  ITEM_SUBCLASS_NAMES_ZH,
  QUALITY_NAMES_EN,
  QUALITY_NAMES_ZH,
  RACE_MASK_ALLIANCE,
  RACE_MASK_HORDE,
  SOURCE_TYPES,
  STAT_TYPE_NAMES_EN,
  STAT_TYPE_NAMES_ZH,
  type ItemQuality,
  type ItemSetType,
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

/** 来源类型 → wowdb_items.source_mask 位；未知类型返回 0（不参与叠加） */
export function getSourceTypeMask(sourceType: string): number {
  const index = (SOURCE_TYPES as readonly string[]).indexOf(sourceType);
  return index < 0 ? 0 : 1 << index;
}

export function getQualityName(quality: number, locale: Locale): string {
  const table: Readonly<Record<number, string>> =
    locale === 'en-US' ? QUALITY_NAMES_EN : QUALITY_NAMES_ZH;
  return table[quality as ItemQuality] ?? '';
}

export function getItemClassName(itemClass: number, locale: Locale): string {
  return (locale === 'en-US' ? ITEM_CLASS_NAMES_EN : ITEM_CLASS_NAMES_ZH)[itemClass] ?? '';
}

export function getItemSetTypeName(setType: ItemSetType, locale: Locale): string {
  return (locale === 'en-US' ? ITEM_SET_TYPE_NAMES_EN : ITEM_SET_TYPE_NAMES_ZH)[setType] ?? '';
}

export function getInventoryTypeName(inventoryType: number, locale: Locale): string {
  return (
    (locale === 'en-US' ? INVENTORY_TYPE_NAMES_EN : INVENTORY_TYPE_NAMES_ZH)[inventoryType] ?? ''
  );
}

export function getBondingName(bonding: number, locale: Locale): string {
  return (locale === 'en-US' ? BONDING_NAMES_EN : BONDING_NAMES_ZH)[bonding] ?? '';
}

export function getStatTypeName(statType: number, locale: Locale): string {
  return (locale === 'en-US' ? STAT_TYPE_NAMES_EN : STAT_TYPE_NAMES_ZH)[statType] ?? '';
}

/** 武器子类 1 / 5 / 8 是斧 / 锤 / 剑的双手变体，0 / 4 / 7 为单手 */
const TWO_HAND_WEAPON_SUBCLASSES = new Set([1, 5, 8]);
const ONE_HAND_WEAPON_SUBCLASSES = new Set([0, 4, 7]);
/** 仅斧 / 锤 / 剑需要单双手前缀，弓 / 匕首 / 法杖等子类名自带语义 */
const HAND_PREFIXED_WEAPON_SUBCLASSES = new Set([0, 1, 4, 5, 7, 8]);

const WEAPON_HAND_BY_SLOT: Readonly<Record<Locale, Readonly<Record<number, string>>>> = {
  'zh-CN': { 13: '单手', 17: '双手', 21: '主手', 22: '副手' },
  'en-US': { 13: 'One-Hand', 17: 'Two-Hand', 21: 'Main Hand', 22: 'Off Hand' },
};

const WEAPON_HAND_BY_SUBCLASS: Readonly<
  Record<Locale, { readonly two: string; readonly one: string }>
> = {
  'zh-CN': { two: '双手', one: '单手' },
  'en-US': { two: 'Two-Hand', one: 'One-Hand' },
};

/** 持握方式优先取装备槽位（inventory_type 13 / 17 / 21 / 22），槽位缺失时回退到子类隐含的单双手 */
function getWeaponHand(itemSubclass: number, inventoryType: number, locale: Locale): string {
  const fromSlot = WEAPON_HAND_BY_SLOT[locale][inventoryType];
  if (fromSlot) return fromSlot;
  if (TWO_HAND_WEAPON_SUBCLASSES.has(itemSubclass)) return WEAPON_HAND_BY_SUBCLASS[locale].two;
  if (ONE_HAND_WEAPON_SUBCLASSES.has(itemSubclass)) return WEAPON_HAND_BY_SUBCLASS[locale].one;
  return '';
}

/** 英文「One-Hand Axe」有空格，中文「单手斧」连写 */
function joinHand(hand: string, base: string, locale: Locale): string {
  if (!hand) return base;
  return locale === 'zh-CN' ? `${hand}${base}` : `${hand} ${base}`;
}

/** 子类的筛选面板文案：武器补齐单手 / 双手前缀，其余直接取表 */
export function getItemSubclassName(
  itemClass: number,
  itemSubclass: number,
  locale: Locale,
): string {
  const base =
    (locale === 'en-US' ? ITEM_SUBCLASS_NAMES_EN : ITEM_SUBCLASS_NAMES_ZH)[itemClass]?.[
      itemSubclass
    ] ?? '';
  if (itemClass !== 2 || !base || !HAND_PREFIXED_WEAPON_SUBCLASSES.has(itemSubclass)) {
    return base;
  }
  return joinHand(getWeaponHand(itemSubclass, 0, locale), base, locale);
}

/** 护甲子类 1–4（布 / 皮 / 锁 / 板）需要带槽位前缀，其余（盾牌 / 圣契 / 魔印…）自带语义 */
const ARMOR_MATERIAL_SUBCLASSES = new Set([1, 2, 3, 4]);

/**
 * Tooltip 双列行（AoWoW / Wowhead 的「槽位｜类型」）：武器左 = 持握（单手 / 双手 / 主手 / 副手）、
 * 右 = 武器类；护甲左 = 槽位、右 = 材质（布 / 皮 / 锁 / 板），杂项护甲（项链 / 戒指 / 饰品 / 披风 /
 * 盾牌）只左；其余大类有槽位（容器 / 圣物…）才出行，没有槽位的消耗品 / 杂项返回 null。
 */
export function getItemSlotAndType(
  itemClass: number,
  itemSubclass: number,
  inventoryType: number,
  locale: Locale,
): { slot: string; type: string } | null {
  const base =
    (locale === 'en-US' ? ITEM_SUBCLASS_NAMES_EN : ITEM_SUBCLASS_NAMES_ZH)[itemClass]?.[
      itemSubclass
    ] ?? '';

  if (itemClass === 2) {
    const hand = getWeaponHand(itemSubclass, inventoryType, locale);
    if (!hand && !base) return null;
    return { slot: hand || base, type: hand ? base : '' };
  }

  const slot = getInventoryTypeName(inventoryType, locale);
  if (itemClass === 4) {
    if (!slot) return base ? { slot: base, type: '' } : null;
    if (ARMOR_MATERIAL_SUBCLASSES.has(itemSubclass)) return { slot, type: base };
    // 杂项护甲：子类名「杂项」没有信息量，只显示槽位；盾牌 / 圣契等子类名与槽位相同也只出一列
    if (itemSubclass === 0 || base === slot) return { slot, type: '' };
    return { slot, type: base };
  }

  return slot ? { slot, type: '' } : null;
}

/**
 * 列表 / 搜索 / Tooltip 的副标题（对标 AoWoW subtext）：
 * 武器「双手斧」「Main Hand Sword」、护甲「头部 板甲」「Head Plate」、杂项护甲取槽位「颈部」，其余取子类名。
 */
export function getItemSubText(
  itemClass: number,
  itemSubclass: number,
  inventoryType: number,
  locale: Locale,
): string {
  const table = locale === 'en-US' ? ITEM_SUBCLASS_NAMES_EN : ITEM_SUBCLASS_NAMES_ZH;
  const base = table[itemClass]?.[itemSubclass] ?? '';

  if (itemClass === 2) {
    if (!base || !HAND_PREFIXED_WEAPON_SUBCLASSES.has(itemSubclass)) return base;
    return joinHand(getWeaponHand(itemSubclass, inventoryType, locale), base, locale);
  }

  if (itemClass === 4) {
    const slot = getInventoryTypeName(inventoryType, locale);
    if (ARMOR_MATERIAL_SUBCLASSES.has(itemSubclass)) {
      return slot ? `${slot} ${base}` : base;
    }
    // 杂项护甲（项链 / 戒指 / 饰品 / 披风）子类名无意义，只显示槽位
    return itemSubclass === 0 ? slot : base || slot;
  }

  return base;
}

/** 胸部筛选需同时命中胸甲（5）与长袍（20），其余槽位 1:1 匹配 */
export function expandSlotFilter(inventoryType: number): number[] {
  return inventoryType === 5 ? [5, 20] : [inventoryType];
}
