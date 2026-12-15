import { CREATURE_RANK_COLORS, type ItemQuality, QUALITY_COLORS } from '@acore-wowdb/shared';

export function qualityColor(quality: number): string {
  return QUALITY_COLORS[quality as ItemQuality] ?? '#ffffff';
}

export function rankColor(rankType: number): string {
  return CREATURE_RANK_COLORS[rankType] ?? '#ffffff';
}
