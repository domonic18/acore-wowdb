import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';

export const TABLE_WRAPPER_CLASS =
  'overflow-x-auto rounded-panel border border-edge bg-panel shadow-panel';
// lg 以下不压缩列宽（否则中文名被挤成一字一行），超出面板宽度时靠外层 overflow-x 横向滚动；lg 及以上保持拉伸换行的桌面行为
export const TABLE_CLASS = 'w-full min-w-max border-collapse text-sm lg:min-w-0';
export const THEAD_ROW_CLASS =
  'border-b border-edge bg-panel-raised text-left text-xs text-ink-soft';
export const TH_CLASS = 'px-3 py-2.5 font-semibold whitespace-nowrap';
export const TR_CLASS =
  'border-b border-edge-subtle transition-colors duration-150 last:border-b-0 hover:bg-panel-hover/60';
export const TD_CLASS = 'px-3 py-2 align-middle text-xs text-ink-soft';
/** 首列（名称列）统一加亮，形成视觉锚点 */
export const TD_NAME_CLASS = cn(TD_CLASS, 'font-medium text-ink');

export interface TableColumn {
  readonly label: ReactNode;
  readonly align?: 'left' | 'right' | 'center';
  readonly className?: string;
}

/** 列表页统一数据表：面板容器 + 表头 + 行分隔均来自同一套 token */
export function DataTable({
  columns,
  children,
  wrapperClassName,
}: {
  readonly columns: readonly TableColumn[];
  readonly children: ReactNode;
  readonly wrapperClassName?: string;
}) {
  return (
    <div className={cn(TABLE_WRAPPER_CLASS, wrapperClassName)}>
      <table className={TABLE_CLASS}>
        <thead>
          <tr className={THEAD_ROW_CLASS}>
            {columns.map((column, index) => (
              <th
                key={index}
                scope="col"
                className={cn(
                  TH_CLASS,
                  column.align === 'right' && 'text-right',
                  column.align === 'center' && 'text-center',
                  column.className,
                )}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
