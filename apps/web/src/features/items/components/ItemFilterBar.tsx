import {
  ITEM_CLASS_NAMES_EN,
  ITEM_CLASS_NAMES_ZH,
  ITEM_QUALITIES,
  ITEM_SUBCLASS_NAMES_EN,
  ITEM_SUBCLASS_NAMES_ZH,
  QUALITY_COLORS,
  getInventoryTypeName,
  getItemSubclassName,
  getQualityName,
  type ItemSide,
  type ItemSort,
  type Locale,
} from '@acore-wowdb/shared';

import { type MessageKey, useLocale } from '../../../lib/i18n';

export interface ItemFilterValues {
  readonly q: string;
  readonly classValue: string;
  readonly subclassValue: string;
  readonly qualityValues: readonly number[];
  readonly slotValues: readonly number[];
  readonly minIlvl: string;
  readonly maxIlvl: string;
  readonly minReqLevel: string;
  readonly maxReqLevel: string;
  readonly sideValue: ItemSide | '';
  readonly sort: ItemSort;
}

export interface ItemFilterBarProps {
  readonly values: ItemFilterValues;
  readonly onChange: (patch: Partial<ItemFilterValues>) => void;
  readonly onReset: () => void;
}

const SORT_OPTIONS: readonly { value: ItemSort; labelKey: MessageKey }[] = [
  { value: '-ilvl', labelKey: 'items.sort.ilvlDesc' },
  { value: 'ilvl', labelKey: 'items.sort.ilvlAsc' },
  { value: '-quality', labelKey: 'items.sort.qualityDesc' },
  { value: 'quality', labelKey: 'items.sort.qualityAsc' },
  { value: '-requiredLevel', labelKey: 'items.sort.reqLevelDesc' },
  { value: 'name', labelKey: 'items.sort.nameAsc' },
  { value: 'id', labelKey: 'items.sort.idAsc' },
];

/** 槽位 chips：20 长袍并入「胸部」（expandSlotFilter），23/24/26/27 为客户端废弃或弹药位不单列 */
const SLOT_CHIP_VALUES = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 17, 21, 22, 14, 15, 25, 16, 28, 18, 19,
];

const SIDE_OPTIONS: readonly { value: ItemSide | ''; labelKey: MessageKey }[] = [
  { value: '', labelKey: 'items.filter.sideAny' },
  { value: 'alliance', labelKey: 'items.filter.sideAlliance' },
  { value: 'horde', labelKey: 'items.filter.sideHorde' },
  { value: 'both', labelKey: 'items.filter.sideBoth' },
];

const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

const CHIP_BASE_CLASS =
  'cursor-pointer rounded border px-2 py-1 text-xs leading-5 transition-colors disabled:cursor-not-allowed';

function chipClass(active: boolean): string {
  return active
    ? `${CHIP_BASE_CLASS} border-current bg-[#1e1a08] font-medium text-[#ffd100]`
    : `${CHIP_BASE_CLASS} border-[#2a2d33] bg-[#0b0d10] text-[#a39f93] hover:border-[#8a8463] hover:text-[#e6e1d3]`;
}

function toggleValue(list: readonly number[], value: number): number[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function buildClassOptions(locale: Locale): { value: string; label: string }[] {
  const table = locale === 'en-US' ? ITEM_CLASS_NAMES_EN : ITEM_CLASS_NAMES_ZH;
  return Object.entries(table).map(([key, label]) => ({ value: key, label }));
}

function buildSubclassOptions(
  locale: Locale,
  classNum: number,
): { value: string; label: string }[] {
  const table = locale === 'en-US' ? ITEM_SUBCLASS_NAMES_EN : ITEM_SUBCLASS_NAMES_ZH;
  const subclassMap = table[classNum];
  if (!subclassMap) return [];
  return Object.keys(subclassMap).map((key) => ({
    value: key,
    label: getItemSubclassName(classNum, Number(key), locale) || subclassMap[Number(key)] || key,
  }));
}

const LABEL_CLASS = 'flex flex-col gap-1 text-xs text-[#a39f93]';

export function ItemFilterBar({ values, onChange, onReset }: ItemFilterBarProps) {
  const { locale, t } = useLocale();
  const classNum = values.classValue !== '' ? Number(values.classValue) : undefined;
  const subclassOptions = classNum !== undefined ? buildSubclassOptions(locale, classNum) : [];

  return (
    <div className="space-y-3 rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={LABEL_CLASS}>
          <span>{t('items.filter.keyword')}</span>
          <input
            type="search"
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('items.filter.keywordPlaceholder')}
            className={INPUT_CLASS}
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('items.filter.class')}</span>
          <select
            value={values.classValue}
            onChange={(event) => onChange({ classValue: event.target.value, subclassValue: '' })}
            className={INPUT_CLASS}
          >
            <option value="">{t('items.filter.classAny')}</option>
            {buildClassOptions(locale).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('items.filter.subclass')}</span>
          <select
            value={values.subclassValue}
            disabled={subclassOptions.length === 0}
            onChange={(event) => onChange({ subclassValue: event.target.value })}
            className={`${INPUT_CLASS} disabled:opacity-50`}
          >
            <option value="">{t('items.filter.subclassAny')}</option>
            {subclassOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('items.filter.sort')}</span>
          <select
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as ItemSort })}
            className={INPUT_CLASS}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 w-14 shrink-0 text-xs text-[#a39f93]">
          {t('items.filter.quality')}
        </span>
        {ITEM_QUALITIES.map((quality) => {
          const active = values.qualityValues.includes(quality);
          return (
            <button
              key={quality}
              type="button"
              aria-pressed={active}
              onClick={() =>
                onChange({ qualityValues: toggleValue(values.qualityValues, quality) })
              }
              className={chipClass(active)}
              style={active ? { color: QUALITY_COLORS[quality] } : undefined}
            >
              {getQualityName(quality, locale)}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 w-14 shrink-0 text-xs text-[#a39f93]">{t('items.filter.slot')}</span>
        {SLOT_CHIP_VALUES.map((slot) => {
          const active = values.slotValues.includes(slot);
          return (
            <button
              key={slot}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ slotValues: toggleValue(values.slotValues, slot) })}
              className={chipClass(active)}
            >
              {getInventoryTypeName(slot, locale) || String(slot)}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid grid-cols-2 gap-2">
          <label className={LABEL_CLASS}>
            <span>{t('items.filter.minIlvl')}</span>
            <input
              type="number"
              min={0}
              max={999}
              value={values.minIlvl}
              onChange={(event) => onChange({ minIlvl: event.target.value })}
              placeholder="0"
              className={INPUT_CLASS}
            />
          </label>
          <label className={LABEL_CLASS}>
            <span>{t('items.filter.maxIlvl')}</span>
            <input
              type="number"
              min={0}
              max={999}
              value={values.maxIlvl}
              onChange={(event) => onChange({ maxIlvl: event.target.value })}
              placeholder="999"
              className={INPUT_CLASS}
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className={LABEL_CLASS}>
            <span>{t('items.filter.minReqLevel')}</span>
            <input
              type="number"
              min={0}
              max={80}
              value={values.minReqLevel}
              onChange={(event) => onChange({ minReqLevel: event.target.value })}
              placeholder="0"
              className={INPUT_CLASS}
            />
          </label>
          <label className={LABEL_CLASS}>
            <span>{t('items.filter.maxReqLevel')}</span>
            <input
              type="number"
              min={0}
              max={80}
              value={values.maxReqLevel}
              onChange={(event) => onChange({ maxReqLevel: event.target.value })}
              placeholder="80"
              className={INPUT_CLASS}
            />
          </label>
        </div>

        <div className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>{t('items.filter.side')}</span>
          <div className="flex flex-wrap gap-1.5">
            {SIDE_OPTIONS.map((opt) => (
              <button
                key={opt.value || 'all'}
                type="button"
                aria-pressed={values.sideValue === opt.value}
                onClick={() => onChange({ sideValue: opt.value })}
                className={chipClass(values.sideValue === opt.value)}
              >
                {t(opt.labelKey)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={onReset}
            className="w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]"
          >
            {t('items.filter.reset')}
          </button>
        </div>
      </div>
    </div>
  );
}
