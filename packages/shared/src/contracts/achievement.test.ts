import { describe, expect, it } from 'vitest';

import {
  achievementCategoryListSchema,
  achievementCategorySchema,
  achievementDetailJsonSchema,
  achievementDetailSchema,
  achievementListQuerySchema,
  achievementSummarySchema,
} from './achievement.js';

const SUMMARY = {
  id: 1,
  nameZh: '探索地下城',
  nameEn: 'Explore the Dungeon',
  descriptionZh: null,
  categoryId: 1,
  categoryNameZh: '综合',
  categoryNameEn: 'General',
  parentCategoryId: null,
  points: 10,
  side: 3,
  icon: 'spell_holy_focusedpower',
  rewardZh: '',
};

const DETAIL = {
  ...SUMMARY,
  prevAchievement: null,
  criteria: [{ id: 1, criteriaType: 0, assetId: 1, quantity: 1, descriptionZh: '', orderIndex: 0 }],
  detail: { instanceId: 0, uiOrder: 0, minimumCriteria: 0, sharesCriteria: 0 },
};

describe('achievementListQuerySchema', () => {
  it('当入参为空时应套用分页与排序默认值', () => {
    expect(achievementListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
  });

  it.each([
    ['category 为 0', { category: 0 }],
    ['side 为 0', { side: 0 }],
    ['side 为 4', { side: 4 }],
    ['sort 不在枚举内', { sort: 'category' }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(achievementListQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('achievementSummarySchema / achievementDetailSchema', () => {
  it('当只给必填字段时应补齐默认值', () => {
    expect(
      achievementSummarySchema.parse({ ...SUMMARY, nameEn: undefined, categoryNameZh: undefined }),
    ).toMatchObject({ nameEn: '', categoryNameZh: '' });
  });

  it.each([
    ['nameZh 为空', { ...SUMMARY, nameZh: '' }],
    ['side 越界', { ...SUMMARY, side: 4 }],
    ['points 为负数', { ...SUMMARY, points: -1 }],
    ['parentCategoryId 为 0（应使用 null）', { ...SUMMARY, parentCategoryId: 0 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(achievementSummarySchema.safeParse(input).success).toBe(false);
  });

  it('当详情含标准与前置换成时应解析成功', () => {
    const parsed = achievementDetailSchema.parse({
      ...DETAIL,
      prevAchievement: { id: 2, nameZh: '前置成就', nameEn: '', points: 5, icon: '' },
      detail: { instanceId: 1 },
    });
    expect(parsed.prevAchievement?.id).toBe(2);
    expect(parsed.detail.minimumCriteria).toBe(0);
  });

  it.each([
    ['标准 assetId 为负数', { ...DETAIL, criteria: [{ ...DETAIL.criteria[0], assetId: -1 }] }],
    [
      '前置换成 id 为 0',
      { ...DETAIL, prevAchievement: { id: 0, nameZh: 'x', points: 0, icon: '' } },
    ],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(achievementDetailSchema.safeParse(input).success).toBe(false);
  });

  it('当 detail_json 为空对象时应补齐全部默认值', () => {
    expect(achievementDetailJsonSchema.parse({})).toEqual({
      instanceId: 0,
      uiOrder: 0,
      minimumCriteria: 0,
      sharesCriteria: 0,
    });
  });
});

describe('achievementCategorySchema', () => {
  const category = {
    id: 1,
    parentId: null,
    nameZh: '综合',
    nameEn: 'General',
    uiOrder: 0,
    count: 50,
  };

  it('当分类字段合法时应解析成功并允许嵌套列表', () => {
    expect(achievementCategoryListSchema.parse({ categories: [category] }).categories).toHaveLength(
      1,
    );
  });

  it.each([
    ['parentId 为 0', { ...category, parentId: 0 }],
    ['count 为负数', { ...category, count: -1 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(achievementCategorySchema.safeParse(input).success).toBe(false);
  });
});
