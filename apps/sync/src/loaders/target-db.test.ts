import { describe, expect, it } from 'vitest';

import { quoteIdent, toSqlValue } from './target-db.js';

describe('quoteIdent', () => {
  it('当标识符合法时应加双引号返回', () => {
    expect(quoteIdent('wowdb_items__next')).toBe('"wowdb_items__next"');
  });

  it.each(['wowdb_items; DROP TABLE x', 'a b', 'a"b', '', 'sch.ema'])(
    '当标识符为 %s 时应拒绝拼接',
    (name) => {
      expect(() => quoteIdent(name)).toThrow('非法 SQL 标识符');
    },
  );
});

describe('toSqlValue', () => {
  it('当值为 undefined 时应转为 null 以命中空值', () => {
    expect(toSqlValue(undefined)).toBeNull();
  });

  it('当值为 null 或 Date 时应原样透传', () => {
    const date = new Date('2026-12-18T00:00:00Z');
    expect(toSqlValue(null)).toBeNull();
    expect(toSqlValue(date)).toBe(date);
  });

  it('当值为对象或数组时应序列化为 JSON 文本（jsonb 列不接受 PG 数组字面量）', () => {
    expect(toSqlValue({ pieces: [{ itemId: 1 }] })).toBe('{"pieces":[{"itemId":1}]}');
    expect(toSqlValue([1, 2])).toBe('[1,2]');
  });

  it('当值为标量时应原样透传（布尔列由 pg 按字面量绑定）', () => {
    expect(toSqlValue(true)).toBe(true);
    expect(toSqlValue(3)).toBe(3);
    expect(toSqlValue('x')).toBe('x');
  });
});
