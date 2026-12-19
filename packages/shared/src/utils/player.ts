import type { Locale } from '../constants/locale.js';
import {
  PLAYER_CLASS_MASK_NAMES_EN,
  PLAYER_CLASS_MASK_NAMES_ZH,
  PLAYER_RACE_MASK_NAMES_EN,
  PLAYER_RACE_MASK_NAMES_ZH,
} from '../constants/game.js';

/** 位掩码按位值升序展开为标签；0 / -1（全 1 的无符号形式）表示不限，返回空数组 */
function maskLabels(mask: number, labels: Readonly<Record<number, string>>): string[] {
  if (!Number.isInteger(mask) || mask <= 0 || mask === 0xffffffff) return [];
  const result: string[] = [];
  const sorted = Object.entries(labels)
    .map(([bit, label]) => [Number(bit), label] as const)
    .sort(([a], [b]) => a - b);
  for (const [bit, label] of sorted) {
    if ((mask & bit) === bit) result.push(label);
  }
  return result;
}

/** 任务 / 物品的 AllowableClasses 位掩码 → 职业名 */
export function getAllowableClassLabels(mask: number, locale: Locale): string[] {
  return maskLabels(
    mask,
    locale === 'en-US' ? PLAYER_CLASS_MASK_NAMES_EN : PLAYER_CLASS_MASK_NAMES_ZH,
  );
}

/** 任务 / 物品的 AllowableRaces 位掩码 → 种族名 */
export function getAllowableRaceLabels(mask: number, locale: Locale): string[] {
  return maskLabels(
    mask,
    locale === 'en-US' ? PLAYER_RACE_MASK_NAMES_EN : PLAYER_RACE_MASK_NAMES_ZH,
  );
}
