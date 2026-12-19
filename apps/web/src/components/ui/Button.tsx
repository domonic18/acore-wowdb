import type { ComponentPropsWithRef, ReactNode } from 'react';

import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

const BASE =
  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-40';

const VARIANTS: Readonly<Record<ButtonVariant, string>> = {
  primary:
    'border border-gold/70 bg-gold/15 text-gold shadow-[0_0_14px_rgba(255,209,0,0.08)] hover:border-gold hover:bg-gold/25',
  secondary:
    'border border-edge bg-panel-raised text-ink hover:border-gold-dim hover:bg-panel-hover hover:text-gold aria-pressed:border-gold aria-pressed:bg-gold/15 aria-pressed:text-gold',
  ghost: 'border border-transparent text-ink-soft hover:bg-panel-hover hover:text-gold',
  danger: 'border border-danger-edge bg-danger-bg text-danger hover:border-danger/60',
};

const SIZES: Readonly<Record<ButtonSize, string>> = {
  sm: 'px-2.5 py-1 text-xs',
  md: 'px-3.5 py-1.5 text-sm',
};

export function buttonClass(
  variant: ButtonVariant = 'secondary',
  size: ButtonSize = 'sm',
  className?: string,
): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], className);
}

export interface ButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'className' | 'type'> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly className?: string;
  readonly type?: 'button' | 'submit' | 'reset';
  readonly children?: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'sm',
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonProps, 'children'> {
  readonly 'aria-label': string;
  readonly children: ReactNode;
}

/** 只含图标的方形按钮：必须提供 aria-label；不叠加 SIZES 的内边距（cn 不做冲突合并，px-* / py-* 会压过 p-0 把图标挤成 2px） */
export function IconButton({
  variant = 'ghost',
  size = 'sm',
  className,
  children,
  ...rest
}: IconButtonProps) {
  const dimension = size === 'md' ? 'h-8 w-8' : 'h-6 w-6';
  return (
    <button
      type="button"
      className={cn(BASE, VARIANTS[variant], 'p-0', dimension, className)}
      {...rest}
    >
      {children}
    </button>
  );
}
