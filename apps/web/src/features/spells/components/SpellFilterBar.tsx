import {
  getSpellCategoryName,
  pickNameTable,
  PLAYER_CLASS_MASK_NAMES_EN,
  PLAYER_CLASS_MASK_NAMES_ZH,
  SPELL_CATEGORY_TYPES,
  SPELL_SCHOOL_FLAGS,
  SPELL_SCHOOL_NAMES_EN,
  SPELL_SCHOOL_NAMES_ZH,
  type SpellSort,
} from '@acore-wowdb/shared';
import { Search } from 'lucide-react';

import { Field } from '../../../components/ui/Field';
import { FilterPanel } from '../../../components/ui/FilterPanel';
import { SelectField } from '../../../components/ui/SelectField';
import { TextInput } from '../../../components/ui/TextInput';
import { type MessageKey, useLocale } from '../../../lib/i18n';

export type GlyphTypeValue = '' | '1' | '2';

export interface SpellFilterValues {
  readonly q: string;
  readonly schoolValue: string;
  readonly classValue: string;
  readonly categoryValue: string;
  /** 菜单 / 专业页带入的技能线（单值或 CSV），筛选栏没有对应控件，列表页以提示条回显 */
  readonly skillLineValue: string;
  readonly glyphTypeValue: GlyphTypeValue;
  readonly minLevel: string;
  readonly maxLevel: string;
  readonly sort: SpellSort;
}

export interface SpellFilterBarProps {
  readonly values: SpellFilterValues;
  readonly onChange: (patch: Partial<SpellFilterValues>) => void;
  readonly onReset: () => void;
}

const SORT_OPTIONS: readonly { value: SpellSort; labelKey: MessageKey }[] = [
  { value: 'id', labelKey: 'spells.sort.idAsc' },
  { value: '-id', labelKey: 'spells.sort.idDesc' },
  { value: 'level', labelKey: 'spells.sort.levelAsc' },
  { value: '-level', labelKey: 'spells.sort.levelDesc' },
  { value: 'name', labelKey: 'spells.sort.nameAsc' },
  { value: '-name', labelKey: 'spells.sort.nameDesc' },
];

const GLYPH_TYPE_OPTIONS: readonly { value: '1' | '2'; labelKey: MessageKey }[] = [
  { value: '1', labelKey: 'spells.filter.glyphMajor' },
  { value: '2', labelKey: 'spells.filter.glyphMinor' },
];

export function SpellFilterBar({ values, onChange, onReset }: SpellFilterBarProps) {
  const { locale, t } = useLocale();
  const schoolNames = pickNameTable(SPELL_SCHOOL_NAMES_ZH, SPELL_SCHOOL_NAMES_EN, locale);
  const classNames = pickNameTable(PLAYER_CLASS_MASK_NAMES_ZH, PLAYER_CLASS_MASK_NAMES_EN, locale);
  const isGlyphCategory = values.categoryValue === '9';
  const activeCount =
    (values.q.trim() !== '' ? 1 : 0) +
    (values.schoolValue !== '' ? 1 : 0) +
    (values.classValue !== '' ? 1 : 0) +
    (values.categoryValue !== '' ? 1 : 0) +
    (values.glyphTypeValue !== '' ? 1 : 0) +
    (values.minLevel !== '' ? 1 : 0) +
    (values.maxLevel !== '' ? 1 : 0) +
    (values.sort !== 'id' ? 1 : 0);

  return (
    <FilterPanel activeCount={activeCount} onReset={onReset} resetLabel={t('spells.filter.reset')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('spells.filter.keyword')}>
          <TextInput
            type="search"
            icon={<Search size={14} aria-hidden="true" />}
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('spells.filter.keywordPlaceholder')}
            onClear={() => onChange({ q: '' })}
            clearLabel={t('common.clear')}
          />
        </Field>

        <Field label={t('spells.filter.school')}>
          <SelectField
            value={values.schoolValue}
            onChange={(event) => onChange({ schoolValue: event.target.value })}
          >
            <option value="">{t('spells.filter.schoolAny')}</option>
            {SPELL_SCHOOL_FLAGS.map((flag) => (
              <option key={flag} value={flag}>
                {schoolNames[flag]}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('spells.filter.class')}>
          <SelectField
            value={values.classValue}
            onChange={(event) => onChange({ classValue: event.target.value })}
          >
            <option value="">{t('spells.filter.classAny')}</option>
            {Object.entries(classNames).map(([mask, label]) => (
              <option key={mask} value={mask}>
                {label}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('spells.filter.category')}>
          <SelectField
            value={values.categoryValue}
            onChange={(event) =>
              onChange(
                event.target.value === '9'
                  ? { categoryValue: event.target.value }
                  : { categoryValue: event.target.value, glyphTypeValue: '' },
              )
            }
          >
            <option value="">{t('spells.filter.categoryAny')}</option>
            {SPELL_CATEGORY_TYPES.map((category) => (
              <option key={category} value={category}>
                {getSpellCategoryName(category, locale)}
              </option>
            ))}
          </SelectField>
        </Field>

        {isGlyphCategory && (
          <Field label={t('spells.filter.glyphType')}>
            <SelectField
              value={values.glyphTypeValue}
              onChange={(event) =>
                onChange({ glyphTypeValue: event.target.value as GlyphTypeValue })
              }
            >
              <option value="">{t('spells.filter.glyphTypeAny')}</option>
              {GLYPH_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {t(opt.labelKey)}
                </option>
              ))}
            </SelectField>
          </Field>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Field label={t('spells.filter.minLevel')}>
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
          <Field label={t('spells.filter.maxLevel')}>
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

        <Field label={t('spells.filter.sort')}>
          <SelectField
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as SpellSort })}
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
