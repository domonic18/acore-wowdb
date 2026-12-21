import { useState } from 'react';

import { env } from '../lib/env';
import { qualityColor } from '../lib/quality';

export interface ItemIconProps {
  readonly icon: string;
  readonly name: string;
  readonly quality?: number;
  /** 显式边框色（NPC 按精英类型着色时传入），缺省由 quality 推导 */
  readonly color?: string;
  readonly size?: 'sm' | 'md' | 'lg' | 'xl';
  /** 纯装饰（如首页分区卡）：alt 置空且兜底不加 role / aria-label，不污染外层链接的可访问名称 */
  readonly decorative?: boolean;
}

const SIZE_CLASSES = {
  sm: 'h-6 w-6 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-base',
  // Wowhead 浮窗头部档位 44px（与游戏内图标同尺寸），介于 md 与 lg 之间
  xl: 'h-11 w-11 text-base',
} as const;

const SIZE_PX = { sm: 24, md: 36, lg: 48, xl: 44 } as const;

export function ItemIcon({
  icon,
  name,
  quality = 1,
  color,
  size = 'md',
  decorative = false,
}: ItemIconProps) {
  const [failed, setFailed] = useState(false);
  const borderColor = color ?? qualityColor(quality);
  const baseUrl = env.assetBaseUrl.replace(/\/+$/, '');
  const src = baseUrl && icon ? `${baseUrl}/icons/${icon}.webp` : '';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={decorative ? '' : name}
        aria-hidden={decorative ? true : undefined}
        width={SIZE_PX[size]}
        height={SIZE_PX[size]}
        onError={() => setFailed(true)}
        style={{ borderColor }}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded-md border bg-canvas object-cover shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]`}
      />
    );
  }

  const fallbackChar = name.trim().charAt(0) || '?';

  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative ? true : undefined}
      title={icon || name}
      style={{ borderColor, color: borderColor }}
      className={`${SIZE_CLASSES[size]} inline-flex shrink-0 items-center justify-center rounded-md border bg-gradient-to-br from-panel-raised to-canvas font-display font-bold select-none shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]`}
    >
      {fallbackChar}
    </span>
  );
}
