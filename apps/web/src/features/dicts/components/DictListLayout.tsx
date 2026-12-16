import type { ReactNode } from 'react';

import { Pager } from '../../../components/Pager';
import { useLocale } from '../../../lib/i18n';

export const TABLE_WRAPPER_CLASS = 'overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]';
export const TR_CLASS = 'border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]';
export const TD_CLASS = 'px-3 py-2 text-xs text-[#a39f93]';

const TH_CLASS = 'px-3 py-2.5';

const SECTION_CLASS = 'rounded border border-[#2a2d33] bg-[#12151a] p-4';
const SUBHEAD_CLASS = 'mb-1.5 text-xs font-bold tracking-wider text-[#a39f93] uppercase';

export { SECTION_CLASS, SUBHEAD_CLASS };

/** 表头文案由页面翻译后传入，列顺序即展示顺序 */
export function DictTable({
  columns,
  children,
}: {
  readonly columns: readonly string[];
  readonly children: ReactNode;
}) {
  return (
    <div className={TABLE_WRAPPER_CLASS}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
            {columns.map((column) => (
              <th key={column} className={TH_CLASS} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export interface DictListLayoutProps {
  readonly title: string;
  readonly summary?: ReactNode;
  readonly filter: ReactNode;
  readonly isPending: boolean;
  readonly isError: boolean;
  readonly isEmpty: boolean;
  /** 列表右侧分类侧栏（成就树 / 专业分类…） */
  readonly sidebar?: ReactNode;
  readonly page: number;
  readonly totalPages: number;
  readonly onPageChange: (page: number) => void;
  readonly children: ReactNode;
}

/** 字典列表页骨架：标题 + 计数 + 筛选栏 + （侧栏 +）表格 / 空态 / 错误 + 分页 */
export function DictListLayout({
  title,
  summary,
  filter,
  isPending,
  isError,
  isEmpty,
  sidebar,
  page,
  totalPages,
  onPageChange,
  children,
}: DictListLayoutProps) {
  const { t } = useLocale();
  const showPager = !isPending && !isError && !isEmpty;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold text-[#ffd100]">{title}</h1>
        {summary !== undefined && <span className="text-xs text-[#a39f93]">{summary}</span>}
      </div>

      {filter}

      <div
        className={sidebar ? 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(200px,260px)_1fr]' : ''}
      >
        {sidebar}
        <div className="min-w-0 space-y-4">
          {isPending && <p className="py-6 text-sm text-[#a39f93]">{t('dicts.loading')}</p>}

          {isError && (
            <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
              {t('dicts.loadFailed')}
            </p>
          )}

          {!isPending && !isError && isEmpty && (
            <p className="rounded border border-[#2a2d33] bg-[#12151a] p-6 text-center text-sm text-[#a39f93]">
              {t('dicts.empty')}
            </p>
          )}

          {showPager && (
            <>
              {children}
              <Pager page={page} totalPages={totalPages} onChange={onPageChange} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
