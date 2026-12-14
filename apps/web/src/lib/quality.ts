import { type ItemQuality, QUALITY_COLORS } from '@acore-wowdb/shared';

export function qualityColor(quality: number): string {
  return QUALITY_COLORS[quality as ItemQuality] ?? '#ffffff';
}
