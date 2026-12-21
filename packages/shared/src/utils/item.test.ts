import { describe, expect, it } from 'vitest';

import { RACE_MASK_ALLIANCE, RACE_MASK_HORDE } from '../constants/game.js';
import {
  expandSlotFilter,
  getBondingName,
  getItemClassName,
  getItemSide,
  getItemSetTypeName,
  getItemSlotAndType,
  getItemSubclassName,
  getItemSubText,
  getInventoryTypeName,
  getQualityName,
  getSourceTypeMask,
  getStatTypeName,
} from './item.js';

describe('getItemSlotAndType', () => {
  it.each([
    // 影之哀伤 49623：双手斧（inventory_type 17）
    ['双手武器', 2, 1, 17, '双手', '斧', 'Two-Hand', 'Axe'],
    // 槽位缺失时回退到子类隐含的单双手
    ['单手武器槽位缺失', 2, 0, 0, '单手', '斧', 'One-Hand', 'Axe'],
    // 主手武器（inventory_type 21）
    ['主手武器', 2, 7, 21, '主手', '剑', 'Main Hand', 'Sword'],
    // 弓没有单双手语义，只出武器类；匕首按槽位 13 带单手
    ['弓', 2, 2, 15, '弓', '', 'Bow', ''],
    ['匕首', 2, 15, 13, '单手', '匕首', 'One-Hand', 'Dagger'],
    // 护甲：左槽位、右材质
    ['板甲头', 4, 4, 1, '头部', '板甲', 'Head', 'Plate'],
    ['布甲胸', 4, 1, 5, '胸部', '布甲', 'Chest', 'Cloth'],
    // 杂项护甲：子类名无意义，只出槽位
    ['项链', 4, 0, 2, '颈部', '', 'Neck', ''],
    ['戒指', 4, 0, 11, '手指', '', 'Finger', ''],
    ['披风', 4, 0, 16, '背部', '', 'Back', ''],
    // 盾牌子类名与槽位相同，只出一列
    ['盾牌', 4, 6, 14, '盾牌', '', 'Shield', ''],
    // 其余大类有槽位才出行
    ['容器', 1, 0, 18, '容器', '', 'Bag', ''],
    ['圣物', 4, 7, 28, '圣物', '圣契', 'Relic', 'Libram'],
  ] as const)(
    '当物品为「%s」（class %i / subclass %i / inv %i）时应返回「%s」｜「%s」',
    (_case, itemClass, itemSubclass, inventoryType, slot, type, slotEn, typeEn) => {
      expect(getItemSlotAndType(itemClass, itemSubclass, inventoryType, 'zh-CN')).toEqual({
        slot,
        type,
      });
      expect(getItemSlotAndType(itemClass, itemSubclass, inventoryType, 'en-US')).toEqual({
        slot: slotEn,
        type: typeEn,
      });
    },
  );

  it('当物品没有槽位也没有可显示的类型时应返回 null', () => {
    expect(getItemSlotAndType(0, 1, 0, 'zh-CN')).toBeNull();
    expect(getItemSlotAndType(7, 0, 0, 'zh-CN')).toBeNull();
    expect(getItemSlotAndType(2, 99, 0, 'zh-CN')).toBeNull();
  });
});

describe('getItemSide', () => {
  it.each([
    ['不限种族（0）', 0, 'both'],
    ['源库 -1（不限）', -1, 'both'],
    ['全掩码', 0xffffffff, 'both'],
    ['仅联盟种族', RACE_MASK_ALLIANCE, 'alliance'],
    ['仅人类', 1, 'alliance'],
    ['仅部落种族', RACE_MASK_HORDE, 'horde'],
    ['仅血精灵', 1 << 9, 'horde'],
    ['双方各一种族', 1 | (1 << 9), 'both'],
    ['不含任何玩家种族位', 1 << 24, 'both'],
    // 源库黄金样本：联盟马缰绳 1101 / 部落狼号角 690 / 联盟豹与机械陆行鸟 2098253（高位为客户端扩展位）
    ['联盟专属坐骑（源库 1101）', 1101, 'alliance'],
    ['部落专属坐骑（源库 690）', 690, 'horde'],
    ['联盟专属坐骑含扩展位（源库 2098253）', 2098253, 'alliance'],
  ] as const)('当 AllowableRaces 为 %s 时应判定为 %s', (_case, mask, expected) => {
    expect(getItemSide(mask)).toBe(expected);
  });
});

describe('getQualityName', () => {
  it.each([
    [0, '粗糙', 'Poor'],
    [4, '史诗', 'Epic'],
    [5, '传说', 'Legendary'],
    [7, '传家宝', 'Heirloom'],
    [8, '', ''],
  ])('当品质为 %i 时应返回「%s」/「%s」', (quality, expectedZh, expectedEn) => {
    expect(getQualityName(quality, 'zh-CN')).toBe(expectedZh);
    expect(getQualityName(quality, 'en-US')).toBe(expectedEn);
  });
});

describe('getItemClassName', () => {
  it.each([
    [0, '消耗品', 'Consumable'],
    [2, '武器', 'Weapon'],
    [4, '护甲', 'Armor'],
    [16, '雕文', 'Glyph'],
    [99, '', ''],
  ])('当 item_class=%i 时应返回「%s」/「%s」', (itemClass, expectedZh, expectedEn) => {
    expect(getItemClassName(itemClass, 'zh-CN')).toBe(expectedZh);
    expect(getItemClassName(itemClass, 'en-US')).toBe(expectedEn);
  });
});

describe('getItemSetTypeName', () => {
  it.each([
    ['tier', '团队套装', 'Raid Set'],
    ['pvp', 'PvP 套装', 'PvP Set'],
    ['profession', '专业套装', 'Profession Set'],
    ['other', '其他套装', 'Other Set'],
  ] as const)('当 set_type=%s 时应返回「%s」/「%s」', (setType, expectedZh, expectedEn) => {
    expect(getItemSetTypeName(setType, 'zh-CN')).toBe(expectedZh);
    expect(getItemSetTypeName(setType, 'en-US')).toBe(expectedEn);
  });
});

describe('getItemSubclassName', () => {
  it.each([
    [2, 0, '单手斧', 'One-Hand Axe'],
    [2, 1, '双手斧', 'Two-Hand Axe'],
    [2, 7, '单手剑', 'One-Hand Sword'],
    [2, 10, '法杖', 'Staff'],
    [2, 15, '匕首', 'Dagger'],
    [2, 19, '魔杖', 'Wand'],
    [2, 9, '', ''],
    [4, 4, '板甲', 'Plate'],
    [4, 10, '魔印', 'Sigil'],
    [6, 2, '箭矢', 'Arrow'],
    [7, 1, '零件', 'Parts'],
    [7, 10, '元素', 'Elemental'],
    [9, 6, '炼金术', 'Alchemy'],
    [16, 11, '德鲁伊雕文', 'Druid Glyph'],
  ])(
    '当 class=%i subclass=%i 时应返回「%s」/「%s」',
    (itemClass, itemSubclass, expectedZh, expectedEn) => {
      expect(getItemSubclassName(itemClass, itemSubclass, 'zh-CN')).toBe(expectedZh);
      expect(getItemSubclassName(itemClass, itemSubclass, 'en-US')).toBe(expectedEn);
    },
  );
});

describe('getItemSubText', () => {
  it.each([
    {
      case: '双手斧',
      expectedEn: 'Two-Hand Axe',
      expectedZh: '双手斧',
      itemClass: 2,
      itemSubclass: 1,
      inventoryType: 17,
    },
    {
      case: '主手剑',
      expectedEn: 'Main Hand Sword',
      expectedZh: '主手剑',
      itemClass: 2,
      itemSubclass: 7,
      inventoryType: 21,
    },
    {
      case: '副手锤',
      expectedEn: 'Off Hand Mace',
      expectedZh: '副手锤',
      itemClass: 2,
      itemSubclass: 4,
      inventoryType: 22,
    },
    {
      case: '槽位优先于子类隐含单双手',
      expectedEn: 'One-Hand Axe',
      expectedZh: '单手斧',
      itemClass: 2,
      itemSubclass: 1,
      inventoryType: 13,
    },
    {
      case: '槽位缺失时回退子类',
      expectedEn: 'Two-Hand Sword',
      expectedZh: '双手剑',
      itemClass: 2,
      itemSubclass: 8,
      inventoryType: 0,
    },
    {
      case: '匕首',
      expectedEn: 'Dagger',
      expectedZh: '匕首',
      itemClass: 2,
      itemSubclass: 15,
      inventoryType: 13,
    },
    {
      case: '弓',
      expectedEn: 'Bow',
      expectedZh: '弓',
      itemClass: 2,
      itemSubclass: 2,
      inventoryType: 15,
    },
    {
      case: '魔杖',
      expectedEn: 'Wand',
      expectedZh: '魔杖',
      itemClass: 2,
      itemSubclass: 19,
      inventoryType: 26,
    },
    {
      case: '法杖',
      expectedEn: 'Staff',
      expectedZh: '法杖',
      itemClass: 2,
      itemSubclass: 10,
      inventoryType: 17,
    },
    {
      case: '板甲头盔',
      expectedEn: 'Head Plate',
      expectedZh: '头部 板甲',
      itemClass: 4,
      itemSubclass: 4,
      inventoryType: 1,
    },
    {
      case: '布甲长袍',
      expectedEn: 'Robe Cloth',
      expectedZh: '长袍 布甲',
      itemClass: 4,
      itemSubclass: 1,
      inventoryType: 20,
    },
    {
      case: '项链',
      expectedEn: 'Neck',
      expectedZh: '颈部',
      itemClass: 4,
      itemSubclass: 0,
      inventoryType: 2,
    },
    {
      case: '盾牌',
      expectedEn: 'Shield',
      expectedZh: '盾牌',
      itemClass: 4,
      itemSubclass: 6,
      inventoryType: 14,
    },
    {
      case: '圣契',
      expectedEn: 'Libram',
      expectedZh: '圣契',
      itemClass: 4,
      itemSubclass: 7,
      inventoryType: 28,
    },
    {
      case: '精炼药剂',
      expectedEn: 'Flask',
      expectedZh: '精炼药剂',
      itemClass: 0,
      itemSubclass: 3,
      inventoryType: 0,
    },
    {
      case: '德鲁伊雕文',
      expectedEn: 'Druid Glyph',
      expectedZh: '德鲁伊雕文',
      itemClass: 16,
      itemSubclass: 11,
      inventoryType: 0,
    },
    {
      case: '未知大类',
      expectedEn: '',
      expectedZh: '',
      itemClass: 99,
      itemSubclass: 0,
      inventoryType: 0,
    },
  ])(
    '当物品为 $case 时应返回中英文副标题',
    ({ expectedZh, expectedEn, itemClass, itemSubclass, inventoryType }) => {
      expect(getItemSubText(itemClass, itemSubclass, inventoryType, 'zh-CN')).toBe(expectedZh);
      expect(getItemSubText(itemClass, itemSubclass, inventoryType, 'en-US')).toBe(expectedEn);
    },
  );
});

describe('其余名称查表', () => {
  it('当键存在时应返回名称，不存在时返回空串', () => {
    expect(getInventoryTypeName(17, 'zh-CN')).toBe('双手');
    expect(getInventoryTypeName(17, 'en-US')).toBe('Two-Hand');
    expect(getInventoryTypeName(0, 'en-US')).toBe('');
    expect(getBondingName(1, 'zh-CN')).toBe('拾取后绑定');
    expect(getBondingName(1, 'en-US')).toBe('Binds when picked up');
    expect(getBondingName(0, 'en-US')).toBe('');
    expect(getStatTypeName(44, 'zh-CN')).toBe('护甲穿透等级');
    expect(getStatTypeName(44, 'en-US')).toBe('Armor Penetration Rating');
    expect(getStatTypeName(45, 'zh-CN')).toBe('法术强度');
    expect(getStatTypeName(45, 'en-US')).toBe('Spell Power');
    expect(getStatTypeName(2, 'en-US')).toBe('');
  });
});

describe('expandSlotFilter', () => {
  it('当筛选胸部时应同时命中胸甲与长袍', () => {
    expect(expandSlotFilter(5)).toEqual([5, 20]);
  });

  it('当筛选其他槽位时应保持 1:1 匹配', () => {
    expect(expandSlotFilter(1)).toEqual([1]);
    expect(expandSlotFilter(13)).toEqual([13]);
  });
});

describe('getSourceTypeMask', () => {
  it('当来源类型在白名单内时应返回对应位', () => {
    expect(getSourceTypeMask('drop')).toBe(1 << 0);
    expect(getSourceTypeMask('vendor')).toBe(1 << 1);
    expect(getSourceTypeMask('starter')).toBe(1 << 15);
  });

  it('当来源类型未知时应返回 0', () => {
    expect(getSourceTypeMask('hack')).toBe(0);
  });
});
