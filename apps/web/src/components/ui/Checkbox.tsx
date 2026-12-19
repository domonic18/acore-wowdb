import { Check } from 'lucide-react';
import type { InputHTMLAttributes, ReactNode } from 'react';

import { cn } from '../../lib/cn';

export interface CheckboxProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'className'
> {
  readonly label?: ReactNode;
  readonly className?: string;
}

/** 原生 checkbox（role=checkbox 保留）+ peer 样式自绘勾选框 */
export function Checkbox({ label, className, ...rest }: CheckboxProps) {
  return (
    <label
      className={cn(
        'inline-flex cursor-pointer items-center gap-2 text-sm text-ink select-none',
        className,
      )}
    >
      <input type="checkbox" className="peer sr-only" {...rest} />
      <span
        aria-hidden="true"
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-edge bg-canvas text-canvas transition-all duration-150 peer-hover:border-gold-dim peer-checked:border-gold peer-checked:bg-gold peer-focus-visible:ring-2 peer-focus-visible:ring-gold/70 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-canvas"
      >
        <Check size={12} strokeWidth={3.5} />
      </span>
      {label !== undefined && <span>{label}</span>}
    </label>
  );
}
