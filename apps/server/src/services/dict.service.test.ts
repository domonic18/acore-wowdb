import { describe, expect, it } from 'vitest';

import type { AchievementCategoryRow } from '../repositories/achievement.repo.js';
import { buildAchievementCategories } from './dict.service.js';

function category(id: number, parentId: number | null, uiOrder = 0): AchievementCategoryRow {
  return {
    id,
    parent_id: parentId,
    name_zh: `分类 ${id}`,
    name_en: `Category ${id}`,
    ui_order: uiOrder,
  };
}

describe('buildAchievementCategories', () => {
  it('当分类有子分类时应把子分类的可见成就数累加到根分类', () => {
    const result = buildAchievementCategories(
      [category(81, null, 0), category(149, 81, 1), category(150, 81, 2)],
      new Map([
        [149, 45],
        [150, 37],
      ]),
    );

    expect(result).toEqual([
      { id: 81, parentId: null, nameZh: '分类 81', nameEn: 'Category 81', uiOrder: 0, count: 82 },
      { id: 149, parentId: 81, nameZh: '分类 149', nameEn: 'Category 149', uiOrder: 1, count: 45 },
      { id: 150, parentId: 81, nameZh: '分类 150', nameEn: 'Category 150', uiOrder: 2, count: 37 },
    ]);
  });

  it('当根分类自身直接挂成就时应与子分类计数相加', () => {
    const result = buildAchievementCategories(
      [category(1, null), category(2, 1)],
      new Map([
        [1, 3],
        [2, 4],
      ]),
    );

    expect(result.map((row) => [row.id, row.count])).toEqual([
      [1, 7],
      [2, 4],
    ]);
  });

  it('当分类下没有任何可见成就时 count 应为 0 且忽略不在分类表中的计数键', () => {
    const result = buildAchievementCategories(
      [category(81, null), category(149, 81)],
      new Map([[99999, 10]]),
    );

    expect(result.map((row) => row.count)).toEqual([0, 0]);
  });

  it('当分类为空时应返回空数组', () => {
    expect(buildAchievementCategories([], new Map())).toEqual([]);
  });
});
