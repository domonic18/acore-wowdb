import type { TooltipSocketColor } from '@acore-wowdb/shared';

import { cn } from '../../lib/cn';

/** 插槽图标配色（ItemSocketColor 1 多彩 / 2 红 / 4 黄 / 8 蓝，3.3.5 无棱彩位），描边取同色系暗部 */
const SOCKET_STYLES: Readonly<Record<TooltipSocketColor, { fill: string; stroke: string }>> = {
  meta: { fill: '#b060ff', stroke: '#5a2a8a' },
  red: { fill: '#ff3a3a', stroke: '#8a1414' },
  yellow: { fill: '#ffd100', stroke: '#8a6a00' },
  blue: { fill: '#3a7aff', stroke: '#143a8a' },
};

export interface SocketIconProps {
  readonly color: TooltipSocketColor;
  readonly className?: string;
}

/** 行首 16px 插槽图标（装饰性，插槽名由同行文字给出） */
export function SocketIcon({ color, className }: SocketIconProps) {
  const style = SOCKET_STYLES[color];
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      className={cn('mr-1 inline-block shrink-0 translate-y-[2px]', className)}
    >
      <circle cx="8" cy="8" r="6.5" fill={style.fill} stroke={style.stroke} strokeWidth="1.2" />
      <circle cx="8" cy="8" r="3" fill="rgba(0,0,0,0.25)" />
      <ellipse cx="5.5" cy="5" rx="2.4" ry="1.4" fill="rgba(255,255,255,0.5)" />
    </svg>
  );
}
