import { describe, expect, it } from 'vitest';

import {
  itemSetBonusSchema,
  itemSetDetailSchema,
  itemSetForItemSchema,
  itemSetListQuerySchema,
  itemSetPieceSchema,
  itemSetSummarySchema,
} from './item-set.js';

const SUMMARY = {
  id: 1,
  nameZh: '信仰之战',
  nameEn: 'Battleship',
  classMask: 4294967295,
  setType: 'dungeon' as const,
  minItemLevel: 1,
  maxItemLevel: 1,
  pieceCount: 9,
};

const DETAIL = {
  ...SUMMARY,
  pieces: [
    {
      itemId: 1,
      nameZh: '信仰之战头盔',
      nameEn: '',
      icon: 'inv_helmet_01',
      quality: 2,
      itemLevel: 1,
      reqLevel: 0,
      inventoryType: 1,
    },
  ],
  bonuses: [
    {
      threshold: 2,
      spellId: 1,
      spellNameZh: '',
      spellNameEn: '',
      spellIcon: '',
      spellDescriptionZh: '',
    },
  ],
  requiredSkillId: 0,
  requiredSkillRank: 0,
};

describe('itemSetListQuerySchema', () => {
  it('当入参为空时应套用分页与排序默认值', () => {
    expect(itemSetListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
  });

  it('当 class 与 setType 合法时应解析为数字与枚举', () => {
    expect(itemSetListQuerySchema.parse({ class: '9', setType: 'tier' })).toMatchObject({
      class: 9,
      setType: 'tier',
    });
  });

  it.each([
    ['class 为 0', { class: 0 }],
    ['class 为 12', { class: 12 }],
    ['setType 不在枚举内', { setType: 'legendary' }],
    ['sort 不在枚举内', { sort: 'quality' }],
    ['q 超长', { q: 'x'.repeat(51) }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(itemSetListQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('itemSetSummarySchema / itemSetDetailSchema', () => {
  it('当只给必填字段时应补齐英文名默认值', () => {
    expect(itemSetSummarySchema.parse(SUMMARY)).toMatchObject({ nameEn: 'Battleship' });
  });

  it.each([
    ['setType 不在枚举内', { ...SUMMARY, setType: 'legendary' }],
    ['nameZh 为空', { ...SUMMARY, nameZh: '' }],
    ['pieceCount 为负数', { ...SUMMARY, pieceCount: -1 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(itemSetSummarySchema.safeParse(input).success).toBe(false);
  });

  it('当详情含部件与加成时应解析成功', () => {
    const parsed = itemSetDetailSchema.parse(DETAIL);
    expect(parsed.pieces[0]?.nameEn).toBe('');
    expect(parsed.bonuses[0]?.spellNameZh).toBe('');
  });

  it.each([
    ['部件品质越界', { ...DETAIL, pieces: [{ ...DETAIL.pieces[0], quality: 8 }] }],
    ['部件槽位越界', { ...DETAIL, pieces: [{ ...DETAIL.pieces[0], inventoryType: 29 }] }],
    ['加成阈值为 0', { ...DETAIL, bonuses: [{ ...DETAIL.bonuses[0], threshold: 0 }] }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(itemSetDetailSchema.safeParse(input).success).toBe(false);
  });
});

describe('itemSetPieceSchema / itemSetBonusSchema', () => {
  it('当部件字段合法时应解析成功', () => {
    expect(itemSetPieceSchema.parse(DETAIL.pieces[0]).itemId).toBe(1);
  });

  it('当加成 spellId 为 0 时应拒绝', () => {
    expect(itemSetBonusSchema.safeParse({ ...DETAIL.bonuses[0], spellId: 0 }).success).toBe(false);
  });
});

describe('itemSetForItemSchema', () => {
  it('当物品不属于套装时应允许 itemSet 为 null', () => {
    expect(itemSetForItemSchema.parse({ itemSet: null }).itemSet).toBeNull();
  });

  it('当缺少 itemSet 键时应拒绝', () => {
    expect(itemSetForItemSchema.safeParse({}).success).toBe(false);
  });
});
