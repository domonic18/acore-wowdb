import {
  CREATURE_RANK_NAMES_EN,
  CREATURE_RANK_NAMES_ZH,
  SIDE_NAMES_EN,
  SIDE_NAMES_ZH,
  type Locale,
  type NpcSort,
} from '@acore-wowdb/shared';

import { type MessageKey, useLocale } from '../../../lib/i18n';

export interface NpcFilterValues {
  readonly q: string;
  readonly rankValue: string;
  readonly isBoss: boolean;
  readonly minLevel: string;
  readonly maxLevel: string;
  /** 1 联盟 / 2 部落 / 3 双方；空串为全部（0 中立不作为筛选项） */
  readonly sideValue: string;
  readonly sort: NpcSort;
}

export interface NpcFilterBarProps {
  readonly values: NpcFilterValues;
  readonly onChange: (patch: Partial<NpcFilterValues>) => void;
  readonly onReset: () => void;
}

const SORT_OPTIONS: readonly { value: NpcSort; labelKey: MessageKey }[] = [
  { value: '-level', labelKey: 'npcs.sort.levelDesc' },
  { value: 'level', labelKey: 'npcs.sort.levelAsc' },
  { value: 'name', labelKey: 'npcs.sort.nameAsc' },
  { value: '-name', labelKey: 'npcs.sort.nameDesc' },
  { value: 'id', labelKey: 'npcs.sort.idAsc' },
  { value: '-id', labelKey: 'npcs.sort.idDesc' },
];

// 类型 / 家族的名称真相源在 DBC，待字典表接入后再提供下拉筛选
function buildRankOptions(locale: Locale): { value: string; label: string }[] {
  const table = locale === 'en-US' ? CREATURE_RANK_NAMES_EN : CREATURE_RANK_NAMES_ZH;
  return Object.entries(table).map(([key, label]) => ({ value: key, label }));
}

function buildSideOptions(locale: Locale): { value: string; label: string }[] {
  const table = locale === 'en-US' ? SIDE_NAMES_EN : SIDE_NAMES_ZH;
  return [1, 2, 3].map((side) => ({ value: String(side), label: table[side] ?? String(side) }));
}

const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

const LABEL_CLASS = 'flex flex-col gap-1 text-xs text-[#a39f93]';

export function NpcFilterBar({ values, onChange, onReset }: NpcFilterBarProps) {
  const { locale, t } = useLocale();

  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={LABEL_CLASS}>
          <span>{t('npcs.filter.keyword')}</span>
          <input
            type="search"
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('npcs.filter.keywordPlaceholder')}
            className={INPUT_CLASS}
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('npcs.filter.rank')}</span>
          <select
            value={values.rankValue}
            onChange={(event) => onChange({ rankValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('npcs.filter.rankAny')}</option>
            {buildRankOptions(locale).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className={LABEL_CLASS}>
            <span>{t('npcs.filter.minLevel')}</span>
            <input
              type="number"
              min={1}
              max={255}
              value={values.minLevel}
              onChange={(event) => onChange({ minLevel: event.target.value })}
              placeholder="1"
              className={INPUT_CLASS}
            />
          </label>
          <label className={LABEL_CLASS}>
            <span>{t('npcs.filter.maxLevel')}</span>
            <input
              type="number"
              min={1}
              max={255}
              value={values.maxLevel}
              onChange={(event) => onChange({ maxLevel: event.target.value })}
              placeholder="255"
              className={INPUT_CLASS}
            />
          </label>
        </div>

        <label className={LABEL_CLASS}>
          <span>{t('npcs.filter.side')}</span>
          <select
            value={values.sideValue}
            onChange={(event) => onChange({ sideValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('npcs.filter.sideAny')}</option>
            {buildSideOptions(locale).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('npcs.filter.sort')}</span>
          <select
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as NpcSort })}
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
            checked={values.isBoss}
            onChange={(event) => onChange({ isBoss: event.target.checked })}
            className="accent-[#ffd100]"
          />
          {t('npcs.filter.bossOnly')}
        </label>

        <div className="flex items-end sm:col-span-2 lg:col-span-2">
          <button
            type="button"
            onClick={onReset}
            className="w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]"
          >
            {t('npcs.filter.reset')}
          </button>
        </div>
      </div>
    </div>
  );
}
