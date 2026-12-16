import { describe, expect, it } from 'vitest';

import { skillDetailSchema, skillListQuerySchema, skillSummarySchema } from './skill.js';

const SUMMARY = {
  id: 164,
  categoryId: 11,
  categoryNameZh: '专业',
  categoryNameEn: 'Professions',
  nameZh: '锻造',
  nameEn: 'Blacksmithing',
  icon: 'trade_blacksmithing',
};

describe('skillListQuerySchema', () => {
  it('当入参为空时应套用分页与排序默认值', () => {
    expect(skillListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
  });

  it('当 category 合法时应解析为数字', () => {
    expect(skillListQuerySchema.parse({ category: '11' }).category).toBe(11);
  });

  it.each([
    ['category 为 0', { category: 0 }],
    ['category 超过 255', { category: 256 }],
    ['sort 不在枚举内', { sort: 'icon' }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(skillListQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('skillSummarySchema / skillDetailSchema', () => {
  it('当分类为空时应允许 null 并补齐分类名默认值', () => {
    const parsed = skillSummarySchema.parse({
      ...SUMMARY,
      categoryId: null,
      categoryNameZh: undefined,
    });
    expect(parsed.categoryId).toBeNull();
    expect(parsed.categoryNameZh).toBe('');
  });

  it.each([
    ['nameZh 为空', { ...SUMMARY, nameZh: '' }],
    ['icon 缺失', { ...SUMMARY, icon: undefined }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(skillSummarySchema.safeParse(input).success).toBe(false);
  });

  it('当详情描述为 null 时应解析成功', () => {
    expect(skillDetailSchema.parse({ ...SUMMARY, descriptionZh: null }).descriptionZh).toBeNull();
  });

  it('当详情缺少 descriptionZh 时应拒绝', () => {
    expect(skillDetailSchema.safeParse(SUMMARY).success).toBe(false);
  });
});
