import {
  getSpellCategoryName,
  PLAYER_CLASS_MASK_NAMES_EN,
  PLAYER_CLASS_MASK_NAMES_ZH,
  SPELL_CATEGORY_TYPES,
  SPELL_SCHOOL_FLAGS,
  SPELL_SCHOOL_NAMES_EN,
  SPELL_SCHOOL_NAMES_ZH,
  type SpellSort,
} from '@acore-wowdb/shared';

import { type MessageKey, useLocale } from '../../../lib/i18n';

export interface SpellFilterValues {
  readonly q: string;
  readonly schoolValue: string;
  readonly classValue: string;
  readonly categoryValue: string;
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

const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

const LABEL_CLASS = 'flex flex-col gap-1 text-xs text-[#a39f93]';

const RESET_BUTTON_CLASS =
  'w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]';

export function SpellFilterBar({ values, onChange, onReset }: SpellFilterBarProps) {
  const { locale, t } = useLocale();
  const schoolNames = locale === 'en-US' ? SPELL_SCHOOL_NAMES_EN : SPELL_SCHOOL_NAMES_ZH;
  const classNames = locale === 'en-US' ? PLAYER_CLASS_MASK_NAMES_EN : PLAYER_CLASS_MASK_NAMES_ZH;

  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={LABEL_CLASS}>
          <span>{t('spells.filter.keyword')}</span>
          <input
            type="search"
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('spells.filter.keywordPlaceholder')}
            className={INPUT_CLASS}
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('spells.filter.school')}</span>
          <select
            value={values.schoolValue}
            onChange={(event) => onChange({ schoolValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('spells.filter.schoolAny')}</option>
            {SPELL_SCHOOL_FLAGS.map((flag) => (
              <option key={flag} value={flag}>
                {schoolNames[flag]}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('spells.filter.class')}</span>
          <select
            value={values.classValue}
            onChange={(event) => onChange({ classValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('spells.filter.classAny')}</option>
            {Object.entries(classNames).map(([mask, label]) => (
              <option key={mask} value={mask}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('spells.filter.category')}</span>
          <select
            value={values.categoryValue}
            onChange={(event) => onChange({ categoryValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('spells.filter.categoryAny')}</option>
            {SPELL_CATEGORY_TYPES.map((category) => (
              <option key={category} value={category}>
                {getSpellCategoryName(category, locale)}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('spells.filter.minLevel')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={80}
            value={values.minLevel}
            onChange={(event) => onChange({ minLevel: event.target.value })}
            className={INPUT_CLASS}
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('spells.filter.maxLevel')}</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={80}
            value={values.maxLevel}
            onChange={(event) => onChange({ maxLevel: event.target.value })}
            className={INPUT_CLASS}
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('spells.filter.sort')}</span>
          <select
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as SpellSort })}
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
          <button type="button" onClick={onReset} className={RESET_BUTTON_CLASS}>
            {t('spells.filter.reset')}
          </button>
        </div>
      </div>
    </div>
  );
}
