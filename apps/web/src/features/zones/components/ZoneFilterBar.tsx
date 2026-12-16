import {
  EXPANSION_NAMES_EN,
  EXPANSION_NAMES_ZH,
  getZoneTypeName,
  ZONE_TYPES,
  type ZoneSort,
  type ZoneType,
} from '@acore-wowdb/shared';

import { type MessageKey, useLocale } from '../../../lib/i18n';

export interface ZoneFilterValues {
  readonly q: string;
  readonly typeValue: ZoneType | '';
  readonly expansionValue: string;
  readonly topOnly: boolean;
  readonly sort: ZoneSort;
}

export interface ZoneFilterBarProps {
  readonly values: ZoneFilterValues;
  readonly onChange: (patch: Partial<ZoneFilterValues>) => void;
  readonly onReset: () => void;
}

const SORT_OPTIONS: readonly { value: ZoneSort; labelKey: MessageKey }[] = [
  { value: 'id', labelKey: 'zones.sort.idAsc' },
  { value: '-id', labelKey: 'zones.sort.idDesc' },
  { value: '-level', labelKey: 'zones.sort.levelDesc' },
  { value: 'level', labelKey: 'zones.sort.levelAsc' },
  { value: 'name', labelKey: 'zones.sort.nameAsc' },
  { value: '-name', labelKey: 'zones.sort.nameDesc' },
];

const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

const LABEL_CLASS = 'flex flex-col gap-1 text-xs text-[#a39f93]';

export function ZoneFilterBar({ values, onChange, onReset }: ZoneFilterBarProps) {
  const { locale, t } = useLocale();
  const expansionNames = locale === 'en-US' ? EXPANSION_NAMES_EN : EXPANSION_NAMES_ZH;

  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={LABEL_CLASS}>
          <span>{t('zones.filter.keyword')}</span>
          <input
            type="search"
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('zones.filter.keywordPlaceholder')}
            className={INPUT_CLASS}
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('zones.filter.type')}</span>
          <select
            value={values.typeValue}
            onChange={(event) =>
              onChange({ typeValue: event.target.value as ZoneFilterValues['typeValue'] })
            }
            className={INPUT_CLASS}
          >
            <option value="">{t('zones.filter.typeAny')}</option>
            {ZONE_TYPES.map((type) => (
              <option key={type} value={type}>
                {getZoneTypeName(type, locale)}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('zones.filter.expansion')}</span>
          <select
            value={values.expansionValue}
            onChange={(event) => onChange({ expansionValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('zones.filter.expansionAny')}</option>
            {Object.entries(expansionNames).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('zones.filter.sort')}</span>
          <select
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as ZoneSort })}
            className={INPUT_CLASS}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-sm text-[#e6e1d3]">
          <input
            type="checkbox"
            checked={values.topOnly}
            onChange={(event) => onChange({ topOnly: event.target.checked })}
            className="accent-[#ffd100]"
          />
          {t('zones.filter.topOnly')}
        </label>

        <div className="flex items-end sm:col-span-2 lg:col-span-3">
          <button
            type="button"
            onClick={onReset}
            className="w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]"
          >
            {t('zones.filter.reset')}
          </button>
        </div>
      </div>
    </div>
  );
}
