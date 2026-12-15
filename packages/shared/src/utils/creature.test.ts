import { describe, expect, it } from 'vitest';

import { getCreatureRankNameZh, getNpcFlagLabelsZh, getUnitClassNameZh } from './creature.js';

describe('getCreatureRankNameZh', () => {
  it.each([
    [0, '普通'],
    [1, '精英'],
    [2, '稀有精英'],
    [3, '世界首领'],
    [4, '稀有'],
    [5, '未知'],
  ])('当 rankType 为 %i 时应返回 %s', (rankType, expected) => {
    expect(getCreatureRankNameZh(rankType)).toBe(expected);
  });

  it.each([[6], [-1], [99]])('当 rankType 为 %i（枚举外）时应返回空串', (rankType) => {
    expect(getCreatureRankNameZh(rankType)).toBe('');
  });
});

describe('getUnitClassNameZh', () => {
  it.each([
    [1, '战士'],
    [2, '圣骑士'],
    [4, '法师'],
    [8, '术士'],
  ])('当 unitClass 为 %i 时应返回 %s', (unitClass, expected) => {
    expect(getUnitClassNameZh(unitClass)).toBe(expected);
  });

  it.each([[0], [3], [5], [16]])('当 unitClass 为 %i（枚举外）时应返回空串', (unitClass) => {
    expect(getUnitClassNameZh(unitClass)).toBe('');
  });
});

describe('getNpcFlagLabelsZh', () => {
  it('当 npcFlags 为 0 时应返回空数组', () => {
    expect(getNpcFlagLabelsZh(0)).toEqual([]);
  });

  it.each([[1.5], [-1], [Number.NaN]])(
    '当 npcFlags 为 %s（非法输入）时应返回空数组',
    (npcFlags) => {
      expect(getNpcFlagLabelsZh(npcFlags)).toEqual([]);
    },
  );

  it('当只有对话位时应返回单个标签', () => {
    expect(getNpcFlagLabelsZh(0x00000001)).toEqual(['对话']);
  });

  it('当命中任一商人子位时应折叠为单个「商人」标签', () => {
    for (const bit of [0x00000080, 0x00000100, 0x00000200, 0x00000400, 0x00000800]) {
      expect(getNpcFlagLabelsZh(bit)).toEqual(['商人']);
    }
  });

  it('当同时命中多个商人子位时仍应只输出一个「商人」标签', () => {
    expect(getNpcFlagLabelsZh(0x00000180)).toEqual(['商人']);
  });

  it('当命中商人位与其它职能位时应按位值升序输出且不重复商人标签', () => {
    // 0x00000001 对话 | 0x00000080 商人 | 0x00001000 修理 | 0x00020000 银行
    expect(getNpcFlagLabelsZh(0x00000001 | 0x00000080 | 0x00001000 | 0x00020000)).toEqual([
      '对话',
      '商人',
      '修理',
      '银行',
    ]);
  });

  it('当高位为未登记位时应忽略', () => {
    expect(getNpcFlagLabelsZh(0x80000000)).toEqual([]);
  });
});
