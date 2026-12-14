import { useState } from 'react';

import { env } from '../lib/env';
import { qualityColor } from '../lib/quality';

export interface ItemIconProps {
  readonly icon: string;
  readonly name: string;
  readonly quality?: number;
  readonly size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'h-6 w-6 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-base',
} as const;

export function ItemIcon({ icon, name, quality = 1, size = 'md' }: ItemIconProps) {
  const [failed, setFailed] = useState(false);
  const borderColor = qualityColor(quality);
  const baseUrl = env.assetBaseUrl.replace(/\/+$/, '');
  const src = baseUrl && icon ? `${baseUrl}/icons/${icon}.webp` : '';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        width={size === 'lg' ? 48 : size === 'md' ? 36 : 24}
        height={size === 'lg' ? 48 : size === 'md' ? 36 : 24}
        onError={() => setFailed(true)}
        style={{ borderColor }}
        className={`${SIZE_CLASSES[size]} shrink-0 rounded border bg-[#161920] object-cover`}
      />
    );
  }

  const fallbackChar = name.trim().charAt(0) || '?';

  return (
    <span
      role="img"
      aria-label={name}
      title={icon || name}
      style={{ borderColor, color: borderColor }}
      className={`${SIZE_CLASSES[size]} inline-flex shrink-0 items-center justify-center rounded border bg-[#161920] font-bold select-none`}
    >
      {fallbackChar}
    </span>
  );
}
