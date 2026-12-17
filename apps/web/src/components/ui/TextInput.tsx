import type { InputHTMLAttributes, ReactNode } from 'react';

import { cn } from '../../lib/cn';

export const INPUT_CLASS =
  'w-full rounded-md border border-edge bg-canvas px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted/70 outline-none transition-[border-color,box-shadow] duration-150 hover:border-gold-dim focus:border-gold focus:ring-2 focus:ring-gold/20 disabled:cursor-not-allowed disabled:opacity-50';

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> {
  readonly icon?: ReactNode;
  /** 传入后在输入框有值时显示清空按钮 */
  readonly onClear?: () => void;
  readonly clearLabel?: string;
  readonly className?: string;
  readonly inputClassName?: string;
}

export function TextInput({
  icon,
  onClear,
  clearLabel,
  className,
  inputClassName,
  value,
  ...rest
}: TextInputProps) {
  const hasValue = typeof value === 'string' && value !== '';
  const showClear = onClear !== undefined && hasValue;
  return (
    <span className={cn('relative flex w-full items-center', className)}>
      {icon !== undefined && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 flex text-ink-muted"
        >
          {icon}
        </span>
      )}
      <input
        value={value}
        className={cn(
          INPUT_CLASS,
          icon !== undefined && 'pl-8',
          showClear && 'pr-8',
          inputClassName,
        )}
        {...rest}
      />
      {showClear && (
        <button
          type="button"
          aria-label={clearLabel ?? 'Clear'}
          onClick={onClear}
          className="absolute right-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-panel-hover hover:text-ink"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      )}
    </span>
  );
}
