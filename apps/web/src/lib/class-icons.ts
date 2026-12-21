import {
  classIdMask,
  classIdsOfMask,
  getAllowableClassLabels,
  PLAYER_CLASS_IDS,
  type Locale,
} from '@acore-wowdb/shared';

// 职业 ID 与 AllowableClasses 位掩码互转只有 shared 一份实现（全位 / 覆盖全部已知职业 = 不限）
export { PLAYER_CLASS_IDS, classIdMask, classIdsOfMask };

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
