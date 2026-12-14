import { describe, expect, it } from 'vitest';

import { buildEntityUrl, paginationQuerySchema } from './common.js';

describe('paginationQuerySchema', () => {
  it('当未传分页参数时应套用默认值', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('当传入字符串数字时应强制转换为数值', () => {
    expect(paginationQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it.each([
    ['page 小于 1', { page: 0 }],
    ['pageSize 超过上限 50', { pageSize: 51 }],
    ['page 非整数', { page: 1.5 }],
  ])('当 %s 时应校验失败', (_case, query) => {
    expect(() => paginationQuerySchema.parse(query)).toThrow();
  });
});

describe('buildEntityUrl', () => {
  it('当 baseUrl 带尾斜杠时仍应生成单斜杠 URL', () => {
    expect(buildEntityUrl('https://db.example.com/', 'item', 49623)).toBe(
      'https://db.example.com/item/49623',
    );
  });
});
