import type { Locale } from '../constants/locale.js';
import {
  PLAYER_CLASS_MASK_NAMES_EN,
  PLAYER_CLASS_MASK_NAMES_ZH,
  PLAYER_RACE_MASK_NAMES_EN,
  PLAYER_RACE_MASK_NAMES_ZH,
} from '../constants/game.js';

/**
 * 位掩码按位值升序展开为标签；0 / 负数（-1 的无符号形式即全 1）表示不限。
 * 覆盖全部已知位也视为不限：ICC 武器 / 饰品的 AllowableRaces 常写成 32767（低 15 位全 1），游戏内不出「种族」行
 */
function maskLabels(mask: number, labels: Readonly<Record<number, string>>): string[] {
  if (!Number.isInteger(mask) || mask <= 0 || mask === 0xffffffff) return [];
  const sorted = Object.entries(labels)
    .map(([bit, label]) => [Number(bit), label] as const)
    .sort(([a], [b]) => a - b);
  if (sorted.every(([bit]) => (mask & bit) === bit)) return [];
  const result: string[] = [];
  for (const [bit, label] of sorted) {
    if ((mask & bit) === bit) result.push(label);
  }
  return result;
}

/** 玩家职业 ID（ChrClasses.dbc）：1 战士 … 9 术士、11 德鲁伊（3.3.5 无 10） */
export const PLAYER_CLASS_IDS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11];

/** 职业 ID → AllowableClasses 位（SharedDefines.h Classes：1 << (id - 1)，德鲁伊 11 → 1024） */
export function classIdMask(classId: number): number {
  return 1 << (classId - 1);
}

/**
 * AllowableClasses 位掩码 → 职业 ID 列表（ID 升序）；0 / 负数 / 全位 / 覆盖全部已知职业均表示不限，返回空数组
 * （3.3.5 物品常写 32767 = 低 15 位全 1，等价于全职业）
 */
export function classIdsOfMask(mask: number): number[] {
  if (!Number.isInteger(mask)) return [];
  const bits = mask < 0 ? mask >>> 0 : mask;
  if (bits === 0 || bits === 0xffffffff) return [];
  if (PLAYER_CLASS_IDS.every((classId) => (bits & classIdMask(classId)) !== 0)) return [];
  return PLAYER_CLASS_IDS.filter((classId) => (bits & classIdMask(classId)) !== 0);
}

/** 任务 / 物品的 AllowableClasses 位掩码 → 职业名 */
export function getAllowableClassLabels(mask: number, locale: Locale): string[] {
  const table = locale === 'en-US' ? PLAYER_CLASS_MASK_NAMES_EN : PLAYER_CLASS_MASK_NAMES_ZH;
  const labels: string[] = [];
  for (const classId of classIdsOfMask(mask)) {
    const label = table[classIdMask(classId)];
    if (label !== undefined) labels.push(label);
  }
  return labels;
}

/** 任务 / 物品的 AllowableRaces 位掩码 → 种族名 */
export function getAllowableRaceLabels(mask: number, locale: Locale): string[] {
  return maskLabels(
    mask,
    locale === 'en-US' ? PLAYER_RACE_MASK_NAMES_EN : PLAYER_RACE_MASK_NAMES_ZH,
  );
}
