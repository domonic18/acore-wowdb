import type { CSSProperties, ReactNode } from 'react';

import { cn } from '../../lib/cn';

export type BadgeTone = 'neutral' | 'gold' | 'danger' | 'success';

const TONES: Readonly<Record<BadgeTone, string>> = {
  neutral: 'border-edge bg-canvas text-ink-soft',
  gold: 'border-gold/40 bg-gold/10 text-gold',
  danger: 'border-danger-edge bg-danger-bg text-danger',
  success: 'border-success/30 bg-success/10 text-success',
};

export function Badge({
  tone = 'neutral',
  className,
  style,
  children,
}: {
  readonly tone?: BadgeTone;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap',
        TONES[tone],
        className,
      )}
      style={style}
    >
      {children}
    </span>
  );
}
