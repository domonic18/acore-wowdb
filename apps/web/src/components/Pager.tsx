import { useLocale } from '../lib/i18n';

const BUTTON_CLASS =
  'cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 hover:border-[#ffd100] disabled:opacity-40';

/** 详情页子列表（掉落 / 刷新点 / 出售 …）共用的上一页 / 下一页 */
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
    <div className="mt-3 flex items-center justify-between text-xs">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(Math.max(1, page - 1))}
        className={BUTTON_CLASS}
      >
        {t('common.prevPage')}
      </button>
      <span className="text-[#a39f93]">{t('common.pageStatus', { page, pages: totalPages })}</span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onChange(Math.min(totalPages, page + 1))}
        className={BUTTON_CLASS}
      >
        {t('common.nextPage')}
      </button>
    </div>
  );
}
