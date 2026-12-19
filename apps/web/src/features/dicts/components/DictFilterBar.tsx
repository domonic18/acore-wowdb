import { Search } from 'lucide-react';
import type { ReactNode } from 'react';

import { Field } from '../../../components/ui/Field';
import { FilterPanel } from '../../../components/ui/FilterPanel';
import { SelectField } from '../../../components/ui/SelectField';
import { TextInput } from '../../../components/ui/TextInput';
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
  'w-full rounded border border-edge bg-canvas px-2.5 py-1.5 text-sm text-ink outline-none transition-colors focus:border-gold';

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
  return <Field label={label}>{children}</Field>;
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
  const activeCount =
    (q.trim() !== '' ? 1 : 0) +
    selects.filter((select) => select.value !== (select.options[0]?.value ?? '')).length;

  return (
    <FilterPanel activeCount={activeCount} onReset={onReset} resetLabel={t('dicts.filter.reset')}>
      <div
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${
          GRID_COLS_BY_SELECTS[Math.min(3, selects.length)]
        }`}
      >
        <Field label={t('dicts.filter.keyword')}>
          <TextInput
            type="search"
            icon={<Search size={14} aria-hidden="true" />}
            value={q}
            onChange={(event) => onQChange(event.target.value)}
            placeholder={keywordPlaceholder ?? t('dicts.filter.keyword')}
            onClear={() => onQChange('')}
            clearLabel={t('common.clear')}
          />
        </Field>
        {selects.map((select) => (
          <FilterLabel key={select.label} label={select.label}>
            <SelectField
              value={select.value}
              onChange={(event) => select.onChange(event.target.value)}
            >
              {select.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </SelectField>
          </FilterLabel>
        ))}
      </div>
    </FilterPanel>
  );
}
