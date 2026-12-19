import {
  EXPANSION_NAMES_EN,
  EXPANSION_NAMES_ZH,
  getZoneTypeName,
  pickNameTable,
  ZONE_TYPES,
  type ZoneSort,
  type ZoneType,
} from '@acore-wowdb/shared';
import { Search } from 'lucide-react';

import { Checkbox } from '../../../components/ui/Checkbox';
import { Field } from '../../../components/ui/Field';
import { FilterPanel } from '../../../components/ui/FilterPanel';
import { SelectField } from '../../../components/ui/SelectField';
import { TextInput } from '../../../components/ui/TextInput';
import { type MessageKey, pickText, useLocale } from '../../../lib/i18n';
import { CONTINENTS } from '../../../lib/nav-data';

export interface ZoneFilterValues {
  readonly q: string;
  readonly typeValue: ZoneType | '';
  /** 大陆 mapId（0 东部王国 / 1 卡利姆多 / 530 外域 / 571 诺森德） */
  readonly mapValue: string;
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

export function ZoneFilterBar({ values, onChange, onReset }: ZoneFilterBarProps) {
  const { locale, t } = useLocale();
  const expansionNames = pickNameTable(EXPANSION_NAMES_ZH, EXPANSION_NAMES_EN, locale);
  const activeCount =
    (values.q.trim() !== '' ? 1 : 0) +
    (values.typeValue !== '' ? 1 : 0) +
    (values.mapValue !== '' ? 1 : 0) +
    (values.expansionValue !== '' ? 1 : 0) +
    (values.topOnly ? 1 : 0) +
    (values.sort !== 'id' ? 1 : 0);

  return (
    <FilterPanel activeCount={activeCount} onReset={onReset} resetLabel={t('zones.filter.reset')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('zones.filter.keyword')}>
          <TextInput
            type="search"
            icon={<Search size={14} aria-hidden="true" />}
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('zones.filter.keywordPlaceholder')}
            onClear={() => onChange({ q: '' })}
            clearLabel={t('common.clear')}
          />
        </Field>

        <Field label={t('zones.filter.type')}>
          <SelectField
            value={values.typeValue}
            onChange={(event) =>
              onChange({ typeValue: event.target.value as ZoneFilterValues['typeValue'] })
            }
          >
            <option value="">{t('zones.filter.typeAny')}</option>
            {ZONE_TYPES.map((type) => (
              <option key={type} value={type}>
                {getZoneTypeName(type, locale)}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('zones.filter.map')}>
          <SelectField
            value={values.mapValue}
            onChange={(event) => onChange({ mapValue: event.target.value })}
          >
            <option value="">{t('zones.filter.mapAny')}</option>
            {CONTINENTS.map((continent) => (
              <option key={continent.id} value={String(continent.id)}>
                {pickText(continent.label, locale)}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('zones.filter.expansion')}>
          <SelectField
            value={values.expansionValue}
            onChange={(event) => onChange({ expansionValue: event.target.value })}
          >
            <option value="">{t('zones.filter.expansionAny')}</option>
            {Object.entries(expansionNames).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('zones.filter.sort')}>
          <SelectField
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as ZoneSort })}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </SelectField>
        </Field>

        <div className="flex items-end pb-1.5">
          <Checkbox
            label={t('zones.filter.topOnly')}
            checked={values.topOnly}
            onChange={(event) => onChange({ topOnly: event.target.checked })}
          />
        </div>
      </div>
    </FilterPanel>
  );
}
