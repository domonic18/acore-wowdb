import type { Locale } from '../constants/locale.js';

/**
 * 成对中英静态名表 / 文案表按 UI 语言取值——跨端消费方不得再手写 `locale === 'en-US' ? EN : ZH` 三元。
 */
export function pickNameTable<T>(zhTable: T, enTable: T, locale: Locale): T {
  return locale === 'en-US' ? enTable : zhTable;
}
