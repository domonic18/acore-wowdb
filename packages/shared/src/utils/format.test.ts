import { describe, expect, it } from 'vitest';

import { formatDuration, formatMoney, formatPercent } from './format.js';

describe('formatMoney', () => {
  it.each([
    [0, '0铜'],
    [5, '5铜'],
    [150, '1银50铜'],
    [10_000, '1金'],
    [123_456, '12金34银56铜'],
    [-1, ''],
    [Number.NaN, ''],
  ])('当铜币为 %s 时应返回「%s」', (input, expected) => {
    expect(formatMoney(input)).toBe(expected);
  });
});

describe('formatDuration', () => {
  it.each([
    [0, '瞬发'],
    [500, '500毫秒'],
    [30_000, '30秒'],
    [90_000, '1分30秒'],
    [3_661_000, '1小时1分1秒'],
    [86_400_000, '1天'],
    [-1, ''],
  ])('当毫秒为 %s 时应返回「%s」', (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });
});

describe('formatPercent', () => {
  it.each([
    [100, 2, '100%'],
    [50.1, 2, '50.1%'],
    [33.3333, 2, '33.33%'],
    [1000, 0, '1000%'],
    [Number.NaN, 2, ''],
  ])('当值为 %s、保留 %s 位时应返回「%s」', (value, digits, expected) => {
    expect(formatPercent(value, digits)).toBe(expected);
  });
});
