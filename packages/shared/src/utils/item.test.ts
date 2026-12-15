import { describe, expect, it } from 'vitest';

import { RACE_MASK_ALLIANCE, RACE_MASK_HORDE } from '../constants/game.js';
import {
  expandSlotFilter,
  getBondingNameZh,
  getItemClassNameZh,
  getItemSide,
  getItemSubclassNameZh,
  getItemSubTextZh,
  getInventoryTypeNameZh,
  getStatTypeNameZh,
} from './item.js';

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

describe('getItemClassNameZh', () => {
  it.each([
    [0, '消耗品'],
    [2, '武器'],
    [4, '护甲'],
    [16, '雕文'],
    [99, ''],
  ])('当 item_class=%i 时应返回「%s」', (itemClass, expected) => {
    expect(getItemClassNameZh(itemClass)).toBe(expected);
  });
});

describe('getItemSubclassNameZh', () => {
  it.each([
    [2, 0, '单手斧'],
    [2, 1, '双手斧'],
    [2, 7, '单手剑'],
    [2, 10, '法杖'],
    [2, 15, '匕首'],
    [2, 19, '魔杖'],
    [2, 9, ''],
    [4, 4, '板甲'],
    [4, 10, '魔印'],
    [6, 2, '箭矢'],
    [7, 1, '零件'],
    [7, 10, '元素'],
    [9, 6, '炼金术'],
    [16, 11, '德鲁伊雕文'],
  ])('当 class=%i subclass=%i 时应返回「%s」', (itemClass, itemSubclass, expected) => {
    expect(getItemSubclassNameZh(itemClass, itemSubclass)).toBe(expected);
  });
});

describe('getItemSubTextZh', () => {
  it.each([
    { case: '双手斧', expected: '双手斧', itemClass: 2, itemSubclass: 1, inventoryType: 17 },
    { case: '主手剑', expected: '主手剑', itemClass: 2, itemSubclass: 7, inventoryType: 21 },
    { case: '副手锤', expected: '副手锤', itemClass: 2, itemSubclass: 4, inventoryType: 22 },
    {
      case: '槽位优先于子类隐含单双手',
      expected: '单手斧',
      itemClass: 2,
      itemSubclass: 1,
      inventoryType: 13,
    },
    {
      case: '槽位缺失时回退子类',
      expected: '双手剑',
      itemClass: 2,
      itemSubclass: 8,
      inventoryType: 0,
    },
    { case: '匕首', expected: '匕首', itemClass: 2, itemSubclass: 15, inventoryType: 13 },
    { case: '弓', expected: '弓', itemClass: 2, itemSubclass: 2, inventoryType: 15 },
    { case: '魔杖', expected: '魔杖', itemClass: 2, itemSubclass: 19, inventoryType: 26 },
    { case: '法杖', expected: '法杖', itemClass: 2, itemSubclass: 10, inventoryType: 17 },
    { case: '板甲头盔', expected: '头部 板甲', itemClass: 4, itemSubclass: 4, inventoryType: 1 },
    { case: '布甲长袍', expected: '长袍 布甲', itemClass: 4, itemSubclass: 1, inventoryType: 20 },
    { case: '项链', expected: '颈部', itemClass: 4, itemSubclass: 0, inventoryType: 2 },
    { case: '盾牌', expected: '盾牌', itemClass: 4, itemSubclass: 6, inventoryType: 14 },
    { case: '圣契', expected: '圣契', itemClass: 4, itemSubclass: 7, inventoryType: 28 },
    { case: '精炼药剂', expected: '精炼药剂', itemClass: 0, itemSubclass: 3, inventoryType: 0 },
    {
      case: '德鲁伊雕文',
      expected: '德鲁伊雕文',
      itemClass: 16,
      itemSubclass: 11,
      inventoryType: 0,
    },
    { case: '未知大类', expected: '', itemClass: 99, itemSubclass: 0, inventoryType: 0 },
  ])(
    '当物品为 $case 时应返回「$expected」',
    ({ expected, itemClass, itemSubclass, inventoryType }) => {
      expect(getItemSubTextZh(itemClass, itemSubclass, inventoryType)).toBe(expected);
    },
  );
});

describe('其余名称查表', () => {
  it('当键存在时应返回名称，不存在时返回空串', () => {
    expect(getInventoryTypeNameZh(17)).toBe('双手');
    expect(getInventoryTypeNameZh(0)).toBe('');
    expect(getBondingNameZh(1)).toBe('拾取后绑定');
    expect(getBondingNameZh(0)).toBe('');
    expect(getStatTypeNameZh(44)).toBe('护甲穿透等级');
    expect(getStatTypeNameZh(45)).toBe('法术强度');
    expect(getStatTypeNameZh(2)).toBe('');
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
