import { Loader2 } from 'lucide-react';

import { cn } from '../../lib/cn';

/** 骨架块：加载中占位，shimmer 动画（reduced-motion 下由全局规则关闭） */
export function Skeleton({ className }: { readonly className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'block animate-shimmer rounded bg-gradient-to-r from-edge-subtle via-panel-hover to-edge-subtle bg-[length:200%_100%]',
        className,
      )}
    />
  );
}

/** 表格加载骨架：小标题 + 若干行 */
export function SkeletonRows({
  rows = 5,
  className,
}: {
  readonly rows?: number;
  readonly className?: string;
}) {
  const widths = ['w-1/4', 'w-1/2', 'w-2/3', 'w-1/3', 'w-1/5'];
  return (
    <div aria-hidden="true" className={cn('space-y-2.5 p-1', className)}>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex items-center gap-3">
          <Skeleton className="h-8 w-8 shrink-0" />
          <Skeleton className="h-3.5 w-1/4" />
          <Skeleton className="h-3.5 w-1/5" />
          <Skeleton className={cn('ml-auto hidden h-3.5 sm:block', widths[row % widths.length])} />
        </div>
      ))}
    </div>
  );
}

/** 详情页加载骨架：标题行 + 若干区块 */
export function SkeletonDetail() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <Skeleton className="h-3 w-32" />
      <div className="flex items-center gap-4">
        <Skeleton className="h-12 w-12 rounded-md" />
        <div className="space-y-2">
          <Skeleton className="h-6 w-56" />
          <Skeleton className="h-3.5 w-32" />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Skeleton className="h-64 rounded-panel" />
        <Skeleton className="h-48 rounded-panel" />
      </div>
    </div>
  );
}

export function Spinner({ className }: { readonly className?: string }) {
  return (
    <Loader2
      aria-hidden="true"
      className={cn('inline-block h-4 w-4 animate-spin text-gold', className)}
    />
  );
}
