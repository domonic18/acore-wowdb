import type { ReactNode } from 'react';

import { ListPageLayout } from '../../../components/ListPageLayout';
import { SECTION_CLASS, SUBHEAD_CLASS } from '../../../components/ui/Detail';
import { DataTable, TABLE_WRAPPER_CLASS, TD_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { useLocale } from '../../../lib/i18n';

export { SECTION_CLASS, SUBHEAD_CLASS, TABLE_WRAPPER_CLASS, TD_CLASS, TR_CLASS };

/** 表头文案由页面翻译后传入，列顺序即展示顺序 */
export function DictTable({
  columns,
  children,
}: {
  readonly columns: readonly string[];
  readonly children: ReactNode;
}) {
  return <DataTable columns={columns.map((column) => ({ label: column }))}>{children}</DataTable>;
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

  return (
    <ListPageLayout
      title={title}
      summary={summary}
      filter={filter}
      isPending={isPending}
      isError={isError}
      isEmpty={isEmpty}
      loadingText={t('dicts.loading')}
      errorText={t('dicts.loadFailed')}
      emptyText={t('dicts.empty')}
      sidebar={sidebar}
      page={page}
      totalPages={totalPages}
      onPageChange={onPageChange}
    >
      {children}
    </ListPageLayout>
  );
}
