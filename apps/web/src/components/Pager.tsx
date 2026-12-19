import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

import { useLocale } from '../lib/i18n';
import { buttonClass, IconButton } from './ui/Button';

/** 详情页子列表（掉落 / 刷新点 / 出售 …）共用的上一页 / 下一页 + 首末页快捷 */
export function Pager({
  page,
  totalPages,
  onChange,
}: {
  readonly page: number;
  readonly totalPages: number;
  readonly onChange: (next: number) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-soft">
      <div className="flex items-center gap-1">
        <IconButton
          aria-label={t('common.firstPage')}
          disabled={page <= 1}
          onClick={() => onChange(1)}
          size="sm"
        >
          <ChevronsLeft size={14} aria-hidden="true" />
        </IconButton>
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(Math.max(1, page - 1))}
          className={buttonClass('secondary', 'sm')}
        >
          <ChevronLeft size={13} aria-hidden="true" />
          {t('common.prevPage')}
        </button>
      </div>
      <span className="tabular-nums">{t('common.pageStatus', { page, pages: totalPages })}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(Math.min(totalPages, page + 1))}
          className={buttonClass('secondary', 'sm')}
        >
          {t('common.nextPage')}
          <ChevronRight size={13} aria-hidden="true" />
        </button>
        <IconButton
          aria-label={t('common.lastPage')}
          disabled={page >= totalPages}
          onClick={() => onChange(totalPages)}
          size="sm"
        >
          <ChevronsRight size={14} aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  );
}
