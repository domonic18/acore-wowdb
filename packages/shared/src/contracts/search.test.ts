import { describe, expect, it } from 'vitest';

import { searchHitSchema, searchQuerySchema } from './search.js';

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
