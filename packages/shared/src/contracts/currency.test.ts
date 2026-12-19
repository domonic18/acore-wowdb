import { describe, expect, it } from 'vitest';

import {
  currencyDetailSchema,
  currencyListQuerySchema,
  currencySummarySchema,
} from './currency.js';

const SUMMARY = {
  id: 1,
  itemId: 49623,
  categoryId: 1,
  categoryNameZh: '经典',
  categoryNameEn: 'Classic',
  nameZh: '英雄纹章',
  nameEn: 'Emblem of Heroism',
  icon: 'spell_holy_summonlightwell',
  descriptionZh: null,
};

describe('currencyListQuerySchema', () => {
  it('当入参为空时应套用分页默认值', () => {
    expect(currencyListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it.each([
    ['category 为 0', { category: 0 }],
    ['category 超过 255', { category: 256 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(currencyListQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('currencySummarySchema', () => {
  it('当分类为 null 时应解析成功并补齐默认值', () => {
    const parsed = currencySummarySchema.parse({ ...SUMMARY, categoryId: null, nameEn: undefined });
    expect(parsed.categoryId).toBeNull();
    expect(parsed.nameEn).toBe('');
    expect(currencyDetailSchema.safeParse(parsed).success).toBe(true);
  });

  it('当 itemId 为 0（无对应物品）时应允许', () => {
    expect(currencySummarySchema.parse({ ...SUMMARY, itemId: 0 }).itemId).toBe(0);
  });

  it.each([
    ['nameZh 为空', { ...SUMMARY, nameZh: '' }],
    ['itemId 为负数', { ...SUMMARY, itemId: -1 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(currencySummarySchema.safeParse(input).success).toBe(false);
  });
});
