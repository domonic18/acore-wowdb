import type { ReactNode } from 'react';

import { useLocale } from '../../../lib/i18n';

export interface DictSelectOption {
  readonly value: string;
  readonly label: string;
}

export interface DictSelect {
  readonly label: string;
  readonly value: string;
  readonly options: readonly DictSelectOption[];
  readonly onChange: (value: string) => void;
}

export interface DictFilterBarProps {
  readonly q: string;
  readonly onQChange: (value: string) => void;
  /** 空值表示不过滤；各页按自身契约给出选项 */
  readonly selects?: readonly DictSelect[];
  readonly keywordPlaceholder?: string;
  readonly onReset: () => void;
}

export const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

const LABEL_CLASS = 'flex flex-col gap-1 text-xs text-[#a39f93]';

const RESET_BUTTON_CLASS =
  'w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]';

/** Tailwind 只打包源码里出现过的字面量类名，列数按字段数查表而不是拼字符串 */
const GRID_COLS_BY_SELECTS: Readonly<Record<number, string>> = {
  0: 'lg:grid-cols-2',
  1: 'lg:grid-cols-3',
  2: 'lg:grid-cols-4',
  3: 'lg:grid-cols-5',
};

export function FilterLabel({
  label,
  children,
}: {
  readonly label: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <label className={LABEL_CLASS}>
      <span>{label}</span>
      {children}
    </label>
  );
}

/** 字典列表页共用筛选栏：关键词 + 任意个下拉 + 重置 */
export function DictFilterBar({
  q,
  onQChange,
  selects = [],
  keywordPlaceholder,
  onReset,
}: DictFilterBarProps) {
  const { t } = useLocale();

  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
          GRID_COLS_BY_SELECTS[Math.min(3, selects.length)]
        }`}
      >
        <FilterLabel label={t('dicts.filter.keyword')}>
          <input
            type="search"
            value={q}
            onChange={(event) => onQChange(event.target.value)}
            placeholder={keywordPlaceholder ?? t('dicts.filter.keyword')}
            className={INPUT_CLASS}
          />
        </FilterLabel>
        {selects.map((select) => (
          <FilterLabel key={select.label} label={select.label}>
            <select
              value={select.value}
              onChange={(event) => select.onChange(event.target.value)}
              className={INPUT_CLASS}
            >
              {select.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </FilterLabel>
        ))}
        <div className="flex items-end">
          <button type="button" onClick={onReset} className={RESET_BUTTON_CLASS}>
            {t('dicts.filter.reset')}
          </button>
        </div>
      </div>
    </div>
  );
}
