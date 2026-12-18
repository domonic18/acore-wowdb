import {
  GAMEOBJECT_TYPE_NAMES_EN,
  GAMEOBJECT_TYPE_NAMES_ZH,
  pickNameTable,
  type ObjectSort,
} from '@acore-wowdb/shared';
import { Search } from 'lucide-react';

import { Field } from '../../../components/ui/Field';
import { FilterPanel } from '../../../components/ui/FilterPanel';
import { SelectField } from '../../../components/ui/SelectField';
import { TextInput } from '../../../components/ui/TextInput';
import { type MessageKey, pickText, useLocale } from '../../../lib/i18n';
import { OBJECT_SKILL_FILTERS } from '../../../lib/nav-data';

export interface ObjectFilterValues {
  readonly q: string;
  readonly typeValue: string;
  /** 所需技能 ID（0 = 无技能要求；菜单用于区分宝箱 / 提箱 / 草药 / 矿脉） */
  readonly reqSkillValue: string;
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

export function ObjectFilterBar({ values, onChange, onReset }: ObjectFilterBarProps) {
  const { locale, t } = useLocale();
  const typeNames = pickNameTable(GAMEOBJECT_TYPE_NAMES_ZH, GAMEOBJECT_TYPE_NAMES_EN, locale);
  const activeCount =
    (values.q.trim() !== '' ? 1 : 0) +
    (values.typeValue !== '' ? 1 : 0) +
    (values.reqSkillValue !== '' ? 1 : 0) +
    (values.sort !== 'id' ? 1 : 0);

  return (
    <FilterPanel activeCount={activeCount} onReset={onReset} resetLabel={t('objects.filter.reset')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('objects.filter.keyword')}>
          <TextInput
            type="search"
            icon={<Search size={14} aria-hidden="true" />}
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('objects.filter.keywordPlaceholder')}
            onClear={() => onChange({ q: '' })}
            clearLabel={t('common.clear')}
          />
        </Field>

        <Field label={t('objects.filter.type')}>
          <SelectField
            value={values.typeValue}
            onChange={(event) => onChange({ typeValue: event.target.value })}
          >
            <option value="">{t('objects.filter.typeAny')}</option>
            {Object.entries(typeNames).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('objects.filter.skill')}>
          <SelectField
            value={values.reqSkillValue}
            onChange={(event) => onChange({ reqSkillValue: event.target.value })}
          >
            <option value="">{t('objects.filter.skillAny')}</option>
            {OBJECT_SKILL_FILTERS.map((skill) => (
              <option key={skill.id} value={String(skill.id)}>
                {pickText(skill.label, locale)}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('objects.filter.sort')}>
          <SelectField
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as ObjectSort })}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </SelectField>
        </Field>
      </div>
    </FilterPanel>
  );
}
