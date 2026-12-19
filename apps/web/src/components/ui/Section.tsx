import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';

/** 详情页 / 富媒体统一区块标题（金色左侧竖条 + display 字体） */
export function SectionTitle({
  title,
  count,
  action,
  className,
}: {
  readonly title: ReactNode;
  readonly count?: ReactNode;
  readonly action?: ReactNode;
  readonly className?: string;
}) {
  return (
    <div className={cn('mb-3 flex flex-wrap items-center justify-between gap-2', className)}>
      <h2 className="flex items-center gap-2 font-display text-base font-bold leading-tight text-gold">
        <span
          aria-hidden="true"
          className="h-4 w-1 shrink-0 rounded-full bg-gradient-to-b from-gold to-gold/25"
        />
        {title}
      </h2>
      <div className="flex items-center gap-2 text-xs text-ink-soft">
        {count !== undefined && count !== null && <span>{count}</span>}
        {action}
      </div>
    </div>
  );
}

export function Section({
  title,
  count,
  action,
  className,
  bodyClassName,
  children,
}: {
  readonly title: ReactNode;
  readonly count?: ReactNode;
  readonly action?: ReactNode;
  readonly className?: string;
  readonly bodyClassName?: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      className={cn('rounded-panel border border-edge bg-panel p-4 shadow-panel sm:p-5', className)}
    >
      <SectionTitle title={title} count={count} action={action} />
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
