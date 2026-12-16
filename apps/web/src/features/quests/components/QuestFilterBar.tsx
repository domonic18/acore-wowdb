import { QUEST_SIDE_NAMES_EN, QUEST_SIDE_NAMES_ZH, type QuestSort } from '@acore-wowdb/shared';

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

const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

const LABEL_CLASS = 'flex flex-col gap-1 text-xs text-[#a39f93]';

const RESET_BUTTON_CLASS =
  'w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]';

export function QuestFilterBar({ values, onChange, onReset }: QuestFilterBarProps) {
  const { locale, t } = useLocale();
  const sideNames = locale === 'en-US' ? QUEST_SIDE_NAMES_EN : QUEST_SIDE_NAMES_ZH;
  const { data: categories } = useQuestCategories();

  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={LABEL_CLASS}>
          <span>{t('quests.filter.keyword')}</span>
          <input
            type="search"
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('quests.filter.keywordPlaceholder')}
            className={INPUT_CLASS}
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('quests.filter.category')}</span>
          <select
            value={values.categoryValue}
            onChange={(event) => onChange({ categoryValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('quests.filter.categoryAny')}</option>
            {(categories ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {locale === 'en-US' && category.nameEn !== '' ? category.nameEn : category.nameZh}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('quests.filter.side')}</span>
          <select
            value={values.sideValue}
            onChange={(event) => onChange({ sideValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('quests.filter.sideAny')}</option>
            {Object.entries(sideNames).map(([side, label]) => (
              <option key={side} value={side}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('quests.filter.sort')}</span>
          <select
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as QuestSort })}
            className={INPUT_CLASS}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('quests.filter.minLevel')}</span>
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
          <span>{t('quests.filter.maxLevel')}</span>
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

        <div className="flex items-end">
          <button type="button" onClick={onReset} className={RESET_BUTTON_CLASS}>
            {t('quests.filter.reset')}
          </button>
        </div>
      </div>
    </div>
  );
}
