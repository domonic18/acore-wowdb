import { getSideName } from '@acore-wowdb/shared';
import { type LucideIcon, Flame, Shield, Swords } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../lib/cn';
import { useLocale } from '../lib/i18n';

const SIDE_ICONS: Readonly<Record<number, LucideIcon>> = {
  1: Shield,
  2: Flame,
  3: Swords,
};

/** 阵营侧图标：联盟盾 / 部落烈焰 / 双方交叉剑（图标库无阵营图标，仅作视觉区分）；中立（0）不渲染 */
export function SideIcon({
  side,
  className,
}: {
  readonly side: number;
  readonly className?: string;
}) {
  const Icon = SIDE_ICONS[side];
  if (Icon === undefined) return null;
  return <Icon className={cn('h-3.5 w-3.5 shrink-0', className)} />;
}

/** 阵营侧文案 + 图标；无名称时回落到 fallback */
export function SideLabel({
  side,
  fallback = '—',
}: {
  readonly side: number;
  readonly fallback?: ReactNode;
}) {
  const { locale } = useLocale();
  const name = getSideName(side, locale);
  if (name === '') return <>{fallback}</>;
  return (
    <span className="inline-flex items-center gap-1.5">
      <SideIcon side={side} />
      {name}
    </span>
  );
}
