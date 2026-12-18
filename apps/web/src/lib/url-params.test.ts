import { describe, expect, it } from 'vitest';

import {
  buildListParams,
  parseBoundedInt,
  parseEnum,
  parseIntList,
  parseOptionalEnum,
  parseOptionalInt,
  parsePage,
} from './url-params';

describe('parseOptionalInt', () => {
  it.each([
    ['12', 12],
    ['0', 0],
    ['-1', undefined],
    ['12a', undefined],
    ['', undefined],
    [null, undefined],
    [undefined, undefined],
    ['99999999999999999999', undefined],
  ] as const)('当输入为 %s 时应返回 %s', (raw, expected) => {
    expect(parseOptionalInt(raw)).toBe(expected);
  });
});

describe('parseIntList', () => {
  it.each([
    ['4,5', [4, 5]],
    ['4, 5,4', [4, 5]],
    ['4,x,5', [4, 5]],
    ['', []],
    [null, []],
  ] as const)('当输入为 %s 时应返回去重后的数字列表', (raw, expected) => {
    expect(parseIntList(raw)).toEqual(expected);
  });
});

describe('parsePage', () => {
  it.each([
    ['3', 3],
    ['0', 1],
    ['x', 1],
    [null, 1],
  ] as const)('当输入为 %s 时应返回 %s', (raw, expected) => {
    expect(parsePage(raw)).toBe(expected);
  });
});

describe('parseBoundedInt', () => {
  it('当整数在区间内时应返回该值', () => {
    expect(parseBoundedInt('5', 1, 10)).toBe(5);
  });

  it('当整数在区间外时应返回 undefined', () => {
    expect(parseBoundedInt('11', 1, 10)).toBeUndefined();
  });
});

describe('parseEnum', () => {
  const values = ['a', 'b'] as const;

  it('当值在枚举内时应返回该值', () => {
    expect(parseEnum('a', values, 'b')).toBe('a');
  });

  it('当值不在枚举内时应返回回落值', () => {
    expect(parseEnum('c', values, 'b')).toBe('b');
    expect(parseEnum(null, values, 'b')).toBe('b');
  });
});

describe('parseOptionalEnum', () => {
  const values = ['a', 'b'] as const;

  it.each([
    ['b', 'b'],
    ['c', null],
    ['', null],
    [null, null],
  ] as const)('当输入为 %s 时应返回 %s', (raw, expected) => {
    expect(parseOptionalEnum(raw, values)).toBe(expected);
  });
});

describe('buildListParams', () => {
  it('当值与默认值相同或为空时应不写进查询串', () => {
    const params = buildListParams({ q: '', sort: 'id', type: 'a', page: 1 }, { sort: 'id' });
    expect(params.toString()).toBe('type=a');
  });

  it('当页码大于 1 时应保留 page 参数', () => {
    const params = buildListParams({ q: 'x', page: 2 }, { sort: 'id' });
    expect(params.toString()).toBe('q=x&page=2');
  });

  it('当参数按对象键顺序输出时应保持插入顺序', () => {
    const params = buildListParams({ b: '2', a: '1' });
    expect(params.toString()).toBe('b=2&a=1');
  });
});
