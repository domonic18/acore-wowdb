import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';

/** 表单字段：上方小号标签 + 下方控件（label 包裹，保证可访问名称来自标签文字） */
export function Field({
  label,
  hint,
  className,
  children,
}: {
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5 text-xs text-ink-soft', className)}>
      <span className="font-medium tracking-wide text-ink-soft">{label}</span>
      {children}
      {hint !== undefined && <span className="text-[11px] text-ink-muted">{hint}</span>}
    </label>
  );
}
