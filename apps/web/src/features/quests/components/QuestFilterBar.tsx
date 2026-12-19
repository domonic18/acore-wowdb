import {
  pickNameTable,
  QUEST_SIDE_NAMES_EN,
  QUEST_SIDE_NAMES_ZH,
  type QuestSort,
} from '@acore-wowdb/shared';
import { Search } from 'lucide-react';

import { Field } from '../../../components/ui/Field';
import { FilterPanel } from '../../../components/ui/FilterPanel';
import { SelectField } from '../../../components/ui/SelectField';
import { TextInput } from '../../../components/ui/TextInput';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { useQuestCategories } from '../hooks';

export interface QuestFilterValues {
  readonly q: string;
  readonly categoryValue: string;
  readonly sideValue: string;
  readonly minLevel: string;
  readonly maxLevel: string;
  readonly sort: QuestSort;
}

export interface QuestFilterBarProps {
  readonly values: QuestFilterValues;
  readonly onChange: (patch: Partial<QuestFilterValues>) => void;
  readonly onReset: () => void;
}

const SORT_OPTIONS: readonly { value: QuestSort; labelKey: MessageKey }[] = [
  { value: 'id', labelKey: 'quests.sort.idAsc' },
  { value: '-id', labelKey: 'quests.sort.idDesc' },
  { value: 'level', labelKey: 'quests.sort.levelAsc' },
  { value: '-level', labelKey: 'quests.sort.levelDesc' },
  { value: 'name', labelKey: 'quests.sort.nameAsc' },
  { value: '-name', labelKey: 'quests.sort.nameDesc' },
];

export function QuestFilterBar({ values, onChange, onReset }: QuestFilterBarProps) {
  const { locale, t } = useLocale();
  const sideNames = pickNameTable(QUEST_SIDE_NAMES_ZH, QUEST_SIDE_NAMES_EN, locale);
  const { data: categories } = useQuestCategories();
  const activeCount =
    (values.q.trim() !== '' ? 1 : 0) +
    (values.categoryValue !== '' ? 1 : 0) +
    (values.sideValue !== '' ? 1 : 0) +
    (values.minLevel !== '' ? 1 : 0) +
    (values.maxLevel !== '' ? 1 : 0) +
    (values.sort !== 'id' ? 1 : 0);

  return (
    <FilterPanel activeCount={activeCount} onReset={onReset} resetLabel={t('quests.filter.reset')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('quests.filter.keyword')}>
          <TextInput
            type="search"
            icon={<Search size={14} aria-hidden="true" />}
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('quests.filter.keywordPlaceholder')}
            onClear={() => onChange({ q: '' })}
            clearLabel={t('common.clear')}
          />
        </Field>

        <Field label={t('quests.filter.category')}>
          <SelectField
            value={values.categoryValue}
            onChange={(event) => onChange({ categoryValue: event.target.value })}
          >
            <option value="">{t('quests.filter.categoryAny')}</option>
            {(categories ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {locale === 'en-US' && category.nameEn !== '' ? category.nameEn : category.nameZh}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('quests.filter.side')}>
          <SelectField
            value={values.sideValue}
            onChange={(event) => onChange({ sideValue: event.target.value })}
          >
            <option value="">{t('quests.filter.sideAny')}</option>
            {Object.entries(sideNames).map(([side, label]) => (
              <option key={side} value={side}>
                {label}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('quests.filter.sort')}>
          <SelectField
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as QuestSort })}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </SelectField>
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label={t('quests.filter.minLevel')}>
            <TextInput
              type="number"
              inputMode="numeric"
              min={0}
              max={80}
              value={values.minLevel}
              onChange={(event) => onChange({ minLevel: event.target.value })}
              placeholder="0"
            />
          </Field>
          <Field label={t('quests.filter.maxLevel')}>
            <TextInput
              type="number"
              inputMode="numeric"
              min={0}
              max={80}
              value={values.maxLevel}
              onChange={(event) => onChange({ maxLevel: event.target.value })}
              placeholder="80"
            />
          </Field>
        </div>
      </div>
    </FilterPanel>
  );
}
