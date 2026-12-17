import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { cn } from '../../lib/cn';

export interface TabItem {
  readonly key: string;
  readonly label: ReactNode;
  readonly to: string;
  readonly active: boolean;
}

/** 结果页分类 tab：role=tab 保留，路由链接驱动，活跃项金色下划线 */
export function Tabs({
  items,
  label,
  className,
}: {
  readonly items: readonly TabItem[];
  readonly label: string;
  readonly className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn('flex flex-wrap items-center gap-1 border-b border-edge', className)}
    >
      {items.map((item) => (
        <Link
          key={item.key}
          to={item.to}
          role="tab"
          aria-selected={item.active}
          className={cn(
            '-mb-px inline-flex items-center gap-1.5 rounded-t-md border-b-2 px-3 py-2 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60',
            item.active
              ? 'border-gold bg-gold/5 font-medium text-gold'
              : 'border-transparent text-ink-soft hover:border-edge hover:bg-panel-hover/60 hover:text-ink',
          )}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
