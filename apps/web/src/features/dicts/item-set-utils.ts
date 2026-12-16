import { getAllowableClassLabels, type Locale } from '@acore-wowdb/shared';

/** 全职业在表里落为无符号 4294967295（-1），掩码展开函数对 0 / -1 返回空数组 */
export function isAllClasses(classMask: number): boolean {
  return classMask === 0 || classMask === 0xffffffff || classMask === -1;
}

export function classMaskText(classMask: number, locale: Locale, allLabel: string): string {
  if (isAllClasses(classMask)) return allLabel;
  return getAllowableClassLabels(classMask, locale).join(' / ') || allLabel;
}
