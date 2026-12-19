import { RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';

import { useLocale } from '../lib/i18n';
import { Button } from './ui/Button';
import { EmptyState } from './ui/EmptyState';
import { ErrorState } from './ui/ErrorState';
import { Pagination } from './ui/Pagination';
import { SkeletonRows } from './ui/Skeleton';

export interface ListPageLayoutProps {
  readonly title: string;
  readonly summary?: ReactNode;
  readonly filter?: ReactNode;
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly isEmpty: boolean;
  readonly loadingText: string;
  readonly errorText: string;
  readonly emptyText: string;
  readonly onRetry?: () => void;
  readonly onClearFilters?: () => void;
  /** 列表右侧分类侧栏（成就树 / 专业分类…） */
  readonly sidebar?: ReactNode;
  readonly page: number;
  readonly totalPages: number;
  readonly onPageChange: (page: number) => void;
  readonly children: ReactNode;
}

/** 全站列表页骨架：标题 + 计数 + 筛选栏 + （侧栏 +）骨架 / 错误 / 空态 / 内容 + 富分页 */
export function ListPageLayout({
  title,
  summary,
  filter,
  isPending,
  isError,
  isEmpty,
  loadingText,
  errorText,
  emptyText,
  onRetry,
  onClearFilters,
  sidebar,
  page,
  totalPages,
  onPageChange,
  children,
}: ListPageLayoutProps) {
  const { t } = useLocale();
  const showContent = !isPending && !isError && !isEmpty;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="font-display text-2xl font-bold leading-tight text-gold sm:text-3xl">
          {title}
        </h1>
        {summary !== undefined && <span className="text-xs text-ink-soft">{summary}</span>}
      </div>

      {filter}

      <div
        className={
          sidebar !== undefined
            ? 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(200px,260px)_1fr]'
            : undefined
        }
      >
        {sidebar}
        <div className="min-w-0 space-y-4">
          {isPending && (
            <div className="rounded-panel border border-edge bg-panel p-4 shadow-panel">
              <span className="sr-only">{loadingText}</span>
              <SkeletonRows rows={6} />
            </div>
          )}

          {isError && (
            <ErrorState message={errorText} onRetry={onRetry} retryLabel={t('common.retry')} />
          )}

          {!isPending && !isError && isEmpty && (
            <EmptyState
              title={emptyText}
              action={
                onClearFilters !== undefined ? (
                  <Button variant="secondary" size="sm" onClick={onClearFilters}>
                    <RotateCcw size={13} aria-hidden="true" />
                    {t('common.clearFilters')}
                  </Button>
                ) : undefined
              }
            />
          )}

          {showContent && (
            <>
              {children}
              <Pagination page={page} totalPages={totalPages} onChange={onPageChange} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
