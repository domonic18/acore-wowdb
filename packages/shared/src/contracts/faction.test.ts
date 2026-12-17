import { describe, expect, it } from 'vitest';

import {
  factionDetailJsonSchema,
  factionDetailSchema,
  factionListQuerySchema,
  factionSummarySchema,
} from './faction.js';

const SUMMARY = {
  id: 72,
  parentFactionId: 1118,
  nameZh: '暴风城',
  nameEn: 'Stormwind City',
  side: 1,
  categoryId: 72,
};

describe('factionListQuerySchema', () => {
  it('当入参为空时应套用分页与排序默认值', () => {
    expect(factionListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
  });

  it('当传入父阵营 ID 时应保留为整数筛选值', () => {
    expect(factionListQuerySchema.parse({ parentFactionId: '1118' }).parentFactionId).toBe(1118);
    expect(factionListQuerySchema.parse({ parentFactionId: '' }).parentFactionId).toBeUndefined();
    expect(factionListQuerySchema.safeParse({ parentFactionId: 0 }).success).toBe(false);
  });

  it.each([
    ['side 为 4', { side: 4 }],
    ['sort 不在枚举内', { sort: 'reputation' }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(factionListQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('factionSummarySchema / factionDetailSchema', () => {
  it('当声望条与父阵营为空时应允许 null', () => {
    const parsed = factionSummarySchema.parse({
      ...SUMMARY,
      parentFactionId: null,
      categoryId: null,
    });
    expect(parsed.parentFactionId).toBeNull();
    expect(parsed.categoryId).toBeNull();
  });

  it.each([
    ['nameZh 为空', { ...SUMMARY, nameZh: '' }],
    ['side 越界', { ...SUMMARY, side: 4 }],
    ['parentFactionId 为 0', { ...SUMMARY, parentFactionId: 0 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(factionSummarySchema.safeParse(input).success).toBe(false);
  });

  it('当详情含声望原值时应解析成功', () => {
    const parsed = factionDetailSchema.parse({
      ...SUMMARY,
      descriptionZh: null,
      parentNameZh: '联盟',
      parentNameEn: 'Alliance',
      detail: { reputationListId: 72, baseRepValues: [0, 0, 0, 0, 0, 0, 0], raceMasks: [1101] },
    });
    expect(parsed.detail.spilloverRateIn).toBe(0);
    expect(parsed.detail.raceMasks).toEqual([1101]);
  });

  it('当 detail_json 为空对象时应补齐全部默认值', () => {
    expect(factionDetailJsonSchema.parse({})).toMatchObject({
      reputationListId: -1,
      baseRepValues: [],
      parentFactionCap: 0,
    });
  });

  it('当 detail_json 含未知键时应忽略', () => {
    expect(factionDetailJsonSchema.parse({ repFlags: [2], unknown: 1 }).repFlags).toEqual([2]);
  });

  it('当 raceMasks 含负数时应拒绝', () => {
    expect(factionDetailJsonSchema.safeParse({ raceMasks: [-1] }).success).toBe(false);
  });
});
