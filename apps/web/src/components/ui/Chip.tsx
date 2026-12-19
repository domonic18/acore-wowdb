import { Check } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

import { cn } from '../../lib/cn';

export interface ChipProps {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
  readonly style?: CSSProperties;
  readonly className?: string;
  readonly disabled?: boolean;
}

/** 多选 / 单选切换芯片：aria-pressed 保留，选中时带勾选图标与金色描边 */
export function Chip({ active, onClick, children, style, className, disabled }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      style={style}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs leading-5 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:cursor-not-allowed disabled:opacity-40',
        active
          ? 'border-current bg-gold/10 font-medium text-gold shadow-[0_0_10px_rgba(255,209,0,0.08)]'
          : 'border-edge bg-canvas text-ink-soft hover:border-gold-dim hover:bg-panel-hover hover:text-ink',
        className,
      )}
    >
      {active && <Check size={11} strokeWidth={3} aria-hidden="true" />}
      {children}
    </button>
  );
}
