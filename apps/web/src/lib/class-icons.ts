import { getAllowableClassLabels, type Locale } from '@acore-wowdb/shared';

/** 玩家职业 ID（ChrClasses.dbc）：1 战士 … 9 术士、11 德鲁伊（3.3.5 无 10） */
export const PLAYER_CLASS_IDS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11];

/** 职业 ID → 图标名后缀（classicon_<后缀> / inv_glyph_major<后缀> / inv_glyph_minor<后缀>，均已对照 acore-resouces 图标库确认存在） */
const CLASS_NAME_SUFFIX: Readonly<Record<number, string>> = {
  1: 'warrior',
  2: 'paladin',
  3: 'hunter',
  4: 'rogue',
  5: 'priest',
  6: 'deathknight',
  7: 'shaman',
  8: 'mage',
  9: 'warlock',
  11: 'druid',
};

/** 资料片序号（Map.dbc Expansion）→ 图标库名 expansionicon_* */
const EXPANSION_ICON_NAMES: Readonly<Record<number, string>> = {
  0: 'expansionicon_classic',
  1: 'expansionicon_burningcrusade',
  2: 'expansionicon_wrathofthelichking',
};

/** 职业 ID → AllowableClasses 位（SharedDefines.h Classes：1 << (id - 1)，德鲁伊 11 → 1024） */
export function classIdMask(classId: number): number {
  return 1 << (classId - 1);
}

/** AllowableClasses 位掩码 → 职业 ID 列表；0 / 负数 / 全位（不限职业）返回空数组 */
export function classIdsOfMask(mask: number): number[] {
  if (!Number.isInteger(mask) || mask <= 0 || mask === 0xffffffff) return [];
  return PLAYER_CLASS_IDS.filter((classId) => (mask & classIdMask(classId)) !== 0);
}

export function classIconName(classId: number): string {
  const suffix = CLASS_NAME_SUFFIX[classId];
  return suffix === undefined ? '' : `classicon_${suffix}`;
}

/** 职业 ID → 双语名，复用 shared 的 AllowableClasses 位掩码名表 */
export function classLabel(classId: number, locale: Locale): string {
  return getAllowableClassLabels(classIdMask(classId), locale)[0] ?? `#${classId}`;
}

export function expansionIconName(expansion: number): string {
  return EXPANSION_ICON_NAMES[expansion] ?? '';
}

/** 雕文物品 / 法术图标：inv_glyph_major<职业> / inv_glyph_minor<职业>（glyphType 1 大 / 2 小） */
export function glyphIconName(classId: number, glyphType: 1 | 2): string {
  const suffix = CLASS_NAME_SUFFIX[classId];
  return suffix === undefined ? '' : `inv_glyph_${glyphType === 1 ? 'major' : 'minor'}${suffix}`;
}
