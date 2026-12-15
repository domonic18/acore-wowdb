import { describe, expect, it } from 'vitest';

import { getCreatureRankName, getNpcFlagLabels, getUnitClassName } from './creature.js';

describe('getCreatureRankName', () => {
  it.each([
    [0, '普通', 'Normal'],
    [1, '精英', 'Elite'],
    [2, '稀有精英', 'Rare Elite'],
    [3, '世界首领', 'World Boss'],
    [4, '稀有', 'Rare'],
    [5, '未知', 'Unknown'],
  ])('当 rankType 为 %i 时应返回 %s / %s', (rankType, expectedZh, expectedEn) => {
    expect(getCreatureRankName(rankType, 'zh-CN')).toBe(expectedZh);
    expect(getCreatureRankName(rankType, 'en-US')).toBe(expectedEn);
  });

  it.each([[6], [-1], [99]])('当 rankType 为 %i（枚举外）时应返回空串', (rankType) => {
    expect(getCreatureRankName(rankType, 'zh-CN')).toBe('');
    expect(getCreatureRankName(rankType, 'en-US')).toBe('');
  });
});

describe('getUnitClassName', () => {
  it.each([
    [1, '战士', 'Warrior'],
    [2, '圣骑士', 'Paladin'],
    [4, '法师', 'Mage'],
    [8, '术士', 'Warlock'],
  ])('当 unitClass 为 %i 时应返回 %s / %s', (unitClass, expectedZh, expectedEn) => {
    expect(getUnitClassName(unitClass, 'zh-CN')).toBe(expectedZh);
    expect(getUnitClassName(unitClass, 'en-US')).toBe(expectedEn);
  });

  it.each([[0], [3], [5], [16]])('当 unitClass 为 %i（枚举外）时应返回空串', (unitClass) => {
    expect(getUnitClassName(unitClass, 'zh-CN')).toBe('');
    expect(getUnitClassName(unitClass, 'en-US')).toBe('');
  });
});

describe('getNpcFlagLabels', () => {
  it('当 npcFlags 为 0 时应返回空数组', () => {
    expect(getNpcFlagLabels(0, 'zh-CN')).toEqual([]);
    expect(getNpcFlagLabels(0, 'en-US')).toEqual([]);
  });

  it.each([[1.5], [-1], [Number.NaN]])(
    '当 npcFlags 为 %s（非法输入）时应返回空数组',
    (npcFlags) => {
      expect(getNpcFlagLabels(npcFlags, 'zh-CN')).toEqual([]);
      expect(getNpcFlagLabels(npcFlags, 'en-US')).toEqual([]);
    },
  );

  it('当只有对话位时应返回单个标签', () => {
    expect(getNpcFlagLabels(0x00000001, 'zh-CN')).toEqual(['对话']);
    expect(getNpcFlagLabels(0x00000001, 'en-US')).toEqual(['Gossip']);
  });

  it('当命中任一商人子位时应折叠为单个商人标签', () => {
    for (const bit of [0x00000080, 0x00000100, 0x00000200, 0x00000400, 0x00000800]) {
      expect(getNpcFlagLabels(bit, 'zh-CN')).toEqual(['商人']);
      expect(getNpcFlagLabels(bit, 'en-US')).toEqual(['Vendor']);
    }
  });

  it('当同时命中多个商人子位时仍应只输出一个商人标签', () => {
    expect(getNpcFlagLabels(0x00000180, 'zh-CN')).toEqual(['商人']);
    expect(getNpcFlagLabels(0x00000180, 'en-US')).toEqual(['Vendor']);
  });

  it('当命中商人位与其它职能位时应按位值升序输出且不重复商人标签', () => {
    // 0x00000001 对话 | 0x00000080 商人 | 0x00001000 修理 | 0x00020000 银行
    const flags = 0x00000001 | 0x00000080 | 0x00001000 | 0x00020000;
    expect(getNpcFlagLabels(flags, 'zh-CN')).toEqual(['对话', '商人', '修理', '银行']);
    expect(getNpcFlagLabels(flags, 'en-US')).toEqual(['Gossip', 'Vendor', 'Repairer', 'Banker']);
  });

  it('当高位为未登记位时应忽略', () => {
    expect(getNpcFlagLabels(0x80000000, 'zh-CN')).toEqual([]);
    expect(getNpcFlagLabels(0x80000000, 'en-US')).toEqual([]);
  });
});
