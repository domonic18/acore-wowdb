import { type LucideIcon, Crown, Shield, Sparkles, Star } from 'lucide-react';

import { cn } from '../lib/cn';
import { useLocale } from '../lib/i18n';
import { Badge } from './ui/Badge';

const RANK_ICONS: Readonly<Record<number, LucideIcon>> = {
  1: Shield,
  2: Sparkles,
  3: Crown,
  4: Star,
};

/** 精英类型图标：精英盾 / 稀有精英闪光 / 世界首领王冠 / 稀有星；普通（0）与未知不渲染 */
export function NpcRankIcon({
  rankType,
  className,
}: {
  readonly rankType: number;
  readonly className?: string;
}) {
  const Icon = RANK_ICONS[rankType];
  if (Icon === undefined) return null;
  return <Icon className={cn('h-3.5 w-3.5 shrink-0', className)} />;
}

/** 首领徽章（王冠 + 文案），NPC 列表 / 详情与区域生物表共用 */
export function BossBadge({ className }: { readonly className?: string }) {
  const { t } = useLocale();
  return (
    <Badge tone="gold" className={className}>
      <Crown className="h-3 w-3" />
      {t('common.boss')}
    </Badge>
  );
}
