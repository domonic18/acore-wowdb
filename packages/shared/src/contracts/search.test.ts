import { describe, expect, it } from 'vitest';

import {
  SEARCH_OVERVIEW_GROUP_LIMIT,
  SEARCH_SUGGEST_LIMIT,
  searchHitSchema,
  searchKeywordQuerySchema,
  searchOverviewSchema,
  searchQuerySchema,
  searchSuggestSchema,
} from './search.js';

describe('searchKeywordQuerySchema / suggest / overview', () => {
  const hit = {
    entityType: 'item',
    entityId: 49623,
    nameZh: '影之哀伤',
    itemLevel: 284,
    reqLevel: 80,
  };

  it('当联想入参为空或超长时应校验失败', () => {
    expect(searchKeywordQuerySchema.parse({ q: ' 影之哀伤 ' })).toEqual({ q: '影之哀伤' });
    expect(() => searchKeywordQuerySchema.parse({ q: '  ' })).toThrow();
    expect(() => searchKeywordQuerySchema.parse({ q: 'a'.repeat(51) })).toThrow();
  });

  it('当联想结果不超过上限时应解析通过，超限应拒绝', () => {
    expect(searchSuggestSchema.parse({ suggestions: [hit] }).suggestions).toHaveLength(1);
    expect(() =>
      searchSuggestSchema.parse({
        suggestions: Array.from({ length: SEARCH_SUGGEST_LIMIT + 1 }, () => hit),
      }),
    ).toThrow();
  });

  it('当总览分组行数不超过上限时应解析通过，超限应拒绝', () => {
    const parsed = searchOverviewSchema.parse({
      groups: [{ entityType: 'item', total: 12, items: [hit] }],
    });
    expect(parsed.groups[0]).toMatchObject({ entityType: 'item', total: 12 });

    expect(() =>
      searchOverviewSchema.parse({
        groups: [
          {
            entityType: 'npc',
            total: 99,
            items: Array.from({ length: SEARCH_OVERVIEW_GROUP_LIMIT + 1 }, () => ({
              ...hit,
              entityType: 'npc',
            })),
          },
        ],
      }),
    ).toThrow();
  });
});

describe('searchQuerySchema', () => {
  it('当只传关键字时应套用默认分页', () => {
    expect(searchQuerySchema.parse({ q: ' 影之哀伤 ' })).toEqual({
      q: '影之哀伤',
      page: 1,
      pageSize: 20,
    });
  });

  it('当传入实体类型与字符串分页时应强制转换', () => {
    expect(
      searchQuerySchema.parse({ q: '巫妖王', type: 'npc', page: '2', pageSize: '10' }),
    ).toEqual({
      q: '巫妖王',
      type: 'npc',
      page: 2,
      pageSize: 10,
    });
  });

  it.each([
    ['关键字为空', { q: '   ' }],
    ['关键字超过 50 字', { q: 'a'.repeat(51) }],
    ['实体类型不在白名单', { q: 'x', type: 'user' }],
  ])('当 %s 时应校验失败', (_case, query) => {
    expect(() => searchQuerySchema.parse(query)).toThrow();
  });
});

describe('searchHitSchema', () => {
  it('当命中行缺省可选字段时应填充默认值', () => {
    expect(
      searchHitSchema.parse({
        entityType: 'item',
        entityId: 49623,
        nameZh: '影之哀伤',
        itemLevel: 284,
        reqLevel: 80,
      }),
    ).toEqual({
      entityType: 'item',
      entityId: 49623,
      nameZh: '影之哀伤',
      nameEn: '',
      subTextZh: '',
      icon: '',
      quality: -1,
      itemLevel: 284,
      reqLevel: 80,
    });
  });

  it('当品质超出 -1–7 时应校验失败', () => {
    expect(() =>
      searchHitSchema.parse({
        entityType: 'item',
        entityId: 1,
        nameZh: 'x',
        quality: 8,
        itemLevel: 1,
        reqLevel: 1,
      }),
    ).toThrow();
  });
});
