import { describe, expect, it } from 'vitest';

import { parseJsonColumn, parseJsonLoose, uniquePositive } from './sql-helpers.js';

describe('parseJsonColumn', () => {
  it.each([
    ['对象原样返回', { a: 1 }, { a: 1 }],
    ['JSON 字符串解析为对象', '{"a":1}', { a: 1 }],
    ['null 回退空对象', null, {}],
    ['数组回退空对象', [1, 2], {}],
    ['标量回退空对象', 42, {}],
    ['非对象 JSON 字符串回退空对象', '[1]', {}],
  ])('当输入为%s时应返回对象', (_case, raw, expected) => {
    expect(parseJsonColumn(raw)).toEqual(expected);
  });
});

describe('parseJsonLoose', () => {
  it.each([
    ['对象原样返回', { a: 1 }, { a: 1 }],
    ['数组原样返回', [1, 2], [1, 2]],
    ['JSON 字符串解析', '[4,5]', [4, 5]],
    ['null 返回 null', null, null],
    ['非法 JSON 字符串返回 null', '[not json', null],
  ])('当输入为%s时应返回解析结果', (_case, raw, expected) => {
    expect(parseJsonLoose(raw)).toEqual(expected);
  });
});

describe('uniquePositive', () => {
  it('当输入含重复 / 非正数 / null 时应去重保序并过滤', () => {
    expect(uniquePositive([3, 1, null, undefined, 0, -2, 3, 1, 2])).toEqual([3, 1, 2]);
  });

  it('当输入为空时应返回空数组', () => {
    expect(uniquePositive([])).toEqual([]);
  });
});
