import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';

import { cn } from '../../lib/cn';
import { useLocale } from '../../lib/i18n';
import { IconButton } from './Button';

export type PageItem = number | 'ellipsis-start' | 'ellipsis-end';

/** 页码窗口：首末页常驻 + 当前页左右各 1 页，间隔用省略号占位 */
export function pageItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const wanted = [...new Set([1, totalPages, page - 1, page, page + 1])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);
  const items: PageItem[] = [];
  let previous: number | undefined;
  for (const value of wanted) {
    if (previous !== undefined && value - previous > 1) {
      items.push(previous < page ? 'ellipsis-start' : 'ellipsis-end');
    }
    items.push(value);
    previous = value;
  }
  return items;
}

const PAGE_BUTTON_CLASS =
  'inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded-md border px-1.5 text-xs tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-35';

export interface PaginationProps {
  readonly page: number;
  readonly totalPages: number;
  readonly onChange: (page: number) => void;
  readonly className?: string;
}

/** 列表富分页：首末页 + 上一页 / 下一页 + 页码窗口 + 页状态 + 跳页 */
export function Pagination({ page, totalPages, onChange, className }: PaginationProps) {
  const { t } = useLocale();
  const jumpId = useId();
  const [jumpValue, setJumpValue] = useState('');
  const safeTotal = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotal);
  const items = safeTotal > 1 ? pageItems(safePage, safeTotal) : [];

  const go = (next: number) => {
    const clamped = Math.min(Math.max(1, next), safeTotal);
    if (clamped !== page) onChange(clamped);
  };

  const handleJump = (event: FormEvent) => {
    event.preventDefault();
    const parsed = Number.parseInt(jumpValue, 10);
    if (!Number.isFinite(parsed)) return;
    go(parsed);
    setJumpValue('');
  };

  return (
    <nav
      aria-label={t('common.pagination')}
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 text-xs text-ink-soft',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-1">
        {safeTotal > 1 && (
          <IconButton
            aria-label={t('common.firstPage')}
            disabled={safePage <= 1}
            onClick={() => go(1)}
            size="md"
          >
            <ChevronsLeft size={15} aria-hidden="true" />
          </IconButton>
        )}
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => go(safePage - 1)}
          className={cn(
            PAGE_BUTTON_CLASS,
            'gap-1 border-edge bg-panel-raised px-2.5 text-ink hover:border-gold-dim hover:text-gold',
          )}
        >
          <ChevronLeft size={14} aria-hidden="true" />
          {t('common.prevPage')}
        </button>
        <button
          type="button"
          disabled={safePage >= safeTotal}
          onClick={() => go(safePage + 1)}
          className={cn(
            PAGE_BUTTON_CLASS,
            'gap-1 border-edge bg-panel-raised px-2.5 text-ink hover:border-gold-dim hover:text-gold',
          )}
        >
          {t('common.nextPage')}
          <ChevronRight size={14} aria-hidden="true" />
        </button>
        {safeTotal > 1 && (
          <IconButton
            aria-label={t('common.lastPage')}
            disabled={safePage >= safeTotal}
            onClick={() => go(safeTotal)}
            size="md"
          >
            <ChevronsRight size={15} aria-hidden="true" />
          </IconButton>
        )}
      </div>

      {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {items.map((item) =>
            typeof item === 'number' ? (
              <button
                key={item}
                type="button"
                aria-current={item === safePage ? 'page' : undefined}
                aria-label={t('common.pageNumber', { page: item })}
                onClick={() => go(item)}
                className={cn(
                  PAGE_BUTTON_CLASS,
                  item === safePage
                    ? 'border-gold/70 bg-gold/15 font-semibold text-gold shadow-[0_0_12px_rgba(255,209,0,0.1)]'
                    : 'border-edge bg-canvas text-ink-soft hover:border-gold-dim hover:text-ink',
                )}
              >
                {item}
              </button>
            ) : (
              <span key={item} aria-hidden="true" className="px-1 text-ink-muted">
                …
              </span>
            ),
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-ink-soft">{t('common.pageStatus', { page, pages: totalPages })}</span>
        {safeTotal > 1 && (
          <form onSubmit={handleJump} className="flex items-center gap-1.5">
            <label htmlFor={jumpId} className="sr-only">
              {t('common.jumpToPage')}
            </label>
            <input
              id={jumpId}
              type="text"
              inputMode="numeric"
              aria-label={t('common.jumpToPage')}
              placeholder={t('common.jumpToPage')}
              value={jumpValue}
              onChange={(event) => setJumpValue(event.target.value.replace(/[^\d]/g, ''))}
              className="h-7 w-16 rounded-md border border-edge bg-canvas px-2 text-center text-xs text-ink placeholder:text-ink-muted/70 outline-none transition-colors duration-150 hover:border-gold-dim focus:border-gold focus:ring-2 focus:ring-gold/20"
            />
            <button
              type="submit"
              className={cn(
                PAGE_BUTTON_CLASS,
                'border-edge bg-panel-raised px-2.5 text-ink hover:border-gold-dim hover:text-gold',
              )}
            >
              {t('common.jump')}
            </button>
          </form>
        )}
      </div>
    </nav>
  );
}
