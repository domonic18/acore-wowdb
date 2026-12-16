import {
  GAMEOBJECT_TYPE_NAMES_EN,
  GAMEOBJECT_TYPE_NAMES_ZH,
  type ObjectSort,
} from '@acore-wowdb/shared';

import { type MessageKey, useLocale } from '../../../lib/i18n';

export interface ObjectFilterValues {
  readonly q: string;
  readonly typeValue: string;
  readonly sort: ObjectSort;
}

export interface ObjectFilterBarProps {
  readonly values: ObjectFilterValues;
  readonly onChange: (patch: Partial<ObjectFilterValues>) => void;
  readonly onReset: () => void;
}

const SORT_OPTIONS: readonly { value: ObjectSort; labelKey: MessageKey }[] = [
  { value: 'id', labelKey: 'objects.sort.idAsc' },
  { value: '-id', labelKey: 'objects.sort.idDesc' },
  { value: 'name', labelKey: 'objects.sort.nameAsc' },
  { value: '-name', labelKey: 'objects.sort.nameDesc' },
];

const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

const LABEL_CLASS = 'flex flex-col gap-1 text-xs text-[#a39f93]';

export function ObjectFilterBar({ values, onChange, onReset }: ObjectFilterBarProps) {
  const { locale, t } = useLocale();
  const typeNames = locale === 'en-US' ? GAMEOBJECT_TYPE_NAMES_EN : GAMEOBJECT_TYPE_NAMES_ZH;

  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={LABEL_CLASS}>
          <span>{t('objects.filter.keyword')}</span>
          <input
            type="search"
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('objects.filter.keywordPlaceholder')}
            className={INPUT_CLASS}
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('objects.filter.type')}</span>
          <select
            value={values.typeValue}
            onChange={(event) => onChange({ typeValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('objects.filter.typeAny')}</option>
            {Object.entries(typeNames).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('objects.filter.sort')}</span>
          <select
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as ObjectSort })}
            className={INPUT_CLASS}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <button
            type="button"
            onClick={onReset}
            className="w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]"
          >
            {t('objects.filter.reset')}
          </button>
        </div>
      </div>
    </div>
  );
}
