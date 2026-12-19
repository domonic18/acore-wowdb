import {
  CREATURE_RANK_COLORS,
  type ItemQuality,
  QUALITY_COLORS,
  SPELL_SCHOOL_FLAGS,
} from '@acore-wowdb/shared';

/** 与 app/theme.css 的 --color-gold 同值（也是客户端默认黄色名 |cffffd100）：style 内联无法用 Tailwind 类时的单一出口 */
export const GOLD_HEX = '#ffd100';

export function qualityColor(quality: number): string {
  return QUALITY_COLORS[quality as ItemQuality] ?? '#ffffff';
}

export function rankColor(rankType: number): string {
  return CREATURE_RANK_COLORS[rankType] ?? '#ffffff';
}

/** 与 SPELL_SCHOOL_FLAGS（1 物理 … 64 奥术）同下标；多学派位掩码取首个命中 */
const SCHOOL_COLORS = [
  '#ffffff',
  '#ffff00',
  '#ff5a36',
  '#1eff00',
  '#40c4ff',
  '#b060ff',
  '#ff6bd6',
] as const;

export function schoolColor(schoolMask: number): string {
  const idx = SPELL_SCHOOL_FLAGS.findIndex((flag) => (schoolMask & flag) !== 0);
  return (idx >= 0 ? SCHOOL_COLORS[idx] : undefined) ?? GOLD_HEX;
}
