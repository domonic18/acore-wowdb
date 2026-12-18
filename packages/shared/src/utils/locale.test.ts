import { describe, expect, it } from 'vitest';

import { pickNameTable } from './locale.js';

describe('pickNameTable', () => {
  const zh: Readonly<Record<number, string>> = { 1: '中文一' };
  const en: Readonly<Record<number, string>> = { 1: 'English One' };

  it.each([
    ['zh-CN', zh],
    ['en-US', en],
  ] as const)('当语言为 %s 时应返回对应语言的表', (locale, expected) => {
    expect(pickNameTable(zh, en, locale)).toBe(expected);
  });

  it('当两个表类型不同时应按同一类型取值', () => {
    expect(pickNameTable('中文', 'English', 'en-US')).toBe('English');
    expect(pickNameTable('中文', 'English', 'zh-CN')).toBe('中文');
  });
});
