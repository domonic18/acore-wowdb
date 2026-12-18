import { describe, expect, it } from 'vitest';

import { formatDuration, formatLevelRange, formatMoney, formatPercent } from './format.js';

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
    expect(formatMoney(input, 'zh-CN')).toBe(expected);
  });

  it.each([
    [0, '0c'],
    [5, '5c'],
    [150, '1s 50c'],
    [10_000, '1g'],
    [123_456, '12g 34s 56c'],
    [-1, ''],
    [Number.NaN, ''],
  ])('当语言为英文且铜币为 %s 时应返回「%s」', (input, expected) => {
    expect(formatMoney(input, 'en-US')).toBe(expected);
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
  ])('当语言为中文且毫秒为 %s 时应返回「%s」', (input, expected) => {
    expect(formatDuration(input, 'zh-CN')).toBe(expected);
  });

  it.each([
    [0, 'Instant'],
    [500, '500ms'],
    [30_000, '30s'],
    [90_000, '1m 30s'],
    [3_661_000, '1h 1m 1s'],
    [900_000_000, '10d 10h'],
    [-1, ''],
  ])('当语言为英文且毫秒为 %s 时应返回「%s」', (input, expected) => {
    expect(formatDuration(input, 'en-US')).toBe(expected);
  });
});

describe('formatLevelRange', () => {
  it.each([
    [1, 10, '1 - 10'],
    [10, 10, '10'],
    [0, 0, '—'],
    [80, 0, '—'],
    [80, -1, '—'],
  ])('当等级为 %s ~ %s 时应返回「%s」', (minLevel, maxLevel, expected) => {
    expect(formatLevelRange(minLevel, maxLevel)).toBe(expected);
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
