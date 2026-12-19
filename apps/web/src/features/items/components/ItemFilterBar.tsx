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
  pickNameTable,
  type ItemSide,
  type ItemSort,
  type Locale,
} from '@acore-wowdb/shared';
import { Search } from 'lucide-react';

import { Chip } from '../../../components/ui/Chip';
import { Field } from '../../../components/ui/Field';
import { FilterPanel } from '../../../components/ui/FilterPanel';
import { SelectField } from '../../../components/ui/SelectField';
import { TextInput } from '../../../components/ui/TextInput';
import { type MessageKey, useLocale } from '../../../lib/i18n';

export type GlyphTypeValue = '' | '1' | '2';

export interface ItemFilterValues {
  readonly q: string;
  readonly classValue: string;
  /** 单个 ID 或菜单带入的 CSV（如 15,13,0,4,7） */
  readonly subclassValue: string;
  readonly glyphTypeValue: GlyphTypeValue;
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

function toggleValue(list: readonly number[], value: number): number[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function buildClassOptions(locale: Locale): { value: string; label: string }[] {
  const table = pickNameTable(ITEM_CLASS_NAMES_ZH, ITEM_CLASS_NAMES_EN, locale);
  return Object.entries(table).map(([key, label]) => ({ value: key, label }));
}

function buildSubclassOptions(
  locale: Locale,
  classNum: number,
): { value: string; label: string }[] {
  const table = pickNameTable(ITEM_SUBCLASS_NAMES_ZH, ITEM_SUBCLASS_NAMES_EN, locale);
  const subclassMap = table[classNum];
  if (!subclassMap) return [];
  return Object.keys(subclassMap).map((key) => ({
    value: key,
    label: getItemSubclassName(classNum, Number(key), locale) || subclassMap[Number(key)] || key,
  }));
}

function subclassName(classNum: number, subclass: number, locale: Locale): string {
  const table = pickNameTable(ITEM_SUBCLASS_NAMES_ZH, ITEM_SUBCLASS_NAMES_EN, locale);
  return (
    getItemSubclassName(classNum, subclass, locale) || table[classNum]?.[subclass] || `#${subclass}`
  );
}

/** 菜单带入的 CSV 子类（如单手 = 15,13,0,4,7）在下拉里合成一个选项，保证受控值有对应 option */
function buildCsvSubclassOption(
  classNum: number,
  csv: string,
  locale: Locale,
): { value: string; label: string } | null {
  if (!csv.includes(',')) return null;
  const names = csv.split(',').map((part) => subclassName(classNum, Number(part), locale));
  return { value: csv, label: names.join(' / ') };
}

const GLYPH_TYPE_OPTIONS: readonly { value: '1' | '2'; labelKey: MessageKey }[] = [
  { value: '1', labelKey: 'items.filter.glyphMajor' },
  { value: '2', labelKey: 'items.filter.glyphMinor' },
];

export function ItemFilterBar({ values, onChange, onReset }: ItemFilterBarProps) {
  const { locale, t } = useLocale();
  const classNum = values.classValue !== '' ? Number(values.classValue) : undefined;
  const subclassOptions = classNum !== undefined ? buildSubclassOptions(locale, classNum) : [];
  const csvSubclassOption =
    classNum !== undefined ? buildCsvSubclassOption(classNum, values.subclassValue, locale) : null;
  const isGlyphClass = classNum === 16;
  const activeCount =
    (values.q.trim() !== '' ? 1 : 0) +
    (values.classValue !== '' ? 1 : 0) +
    (values.subclassValue !== '' ? 1 : 0) +
    (values.glyphTypeValue !== '' ? 1 : 0) +
    values.qualityValues.length +
    values.slotValues.length +
    (values.minIlvl !== '' ? 1 : 0) +
    (values.maxIlvl !== '' ? 1 : 0) +
    (values.minReqLevel !== '' ? 1 : 0) +
    (values.maxReqLevel !== '' ? 1 : 0) +
    (values.sideValue !== '' ? 1 : 0) +
    (values.sort !== '-ilvl' ? 1 : 0);

  return (
    <FilterPanel activeCount={activeCount} onReset={onReset} resetLabel={t('items.filter.reset')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('items.filter.keyword')}>
          <TextInput
            type="search"
            icon={<Search size={14} aria-hidden="true" />}
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('items.filter.keywordPlaceholder')}
            onClear={() => onChange({ q: '' })}
            clearLabel={t('common.clear')}
          />
        </Field>

        <Field label={t('items.filter.class')}>
          <SelectField
            value={values.classValue}
            onChange={(event) =>
              onChange({ classValue: event.target.value, subclassValue: '', glyphTypeValue: '' })
            }
          >
            <option value="">{t('items.filter.classAny')}</option>
            {buildClassOptions(locale).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('items.filter.subclass')}>
          <SelectField
            value={values.subclassValue}
            disabled={subclassOptions.length === 0}
            onChange={(event) => onChange({ subclassValue: event.target.value })}
          >
            <option value="">{t('items.filter.subclassAny')}</option>
            {csvSubclassOption !== null && (
              <option value={csvSubclassOption.value}>{csvSubclassOption.label}</option>
            )}
            {subclassOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectField>
        </Field>

        {isGlyphClass && (
          <Field label={t('items.filter.glyphType')}>
            <SelectField
              value={values.glyphTypeValue}
              onChange={(event) =>
                onChange({ glyphTypeValue: event.target.value as GlyphTypeValue })
              }
            >
              <option value="">{t('items.filter.glyphTypeAny')}</option>
              {GLYPH_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {t(opt.labelKey)}
                </option>
              ))}
            </SelectField>
          </Field>
        )}

        <Field label={t('items.filter.sort')}>
          <SelectField
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as ItemSort })}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {t(opt.labelKey)}
              </option>
            ))}
          </SelectField>
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 w-14 shrink-0 text-xs font-medium text-ink-soft">
          {t('items.filter.quality')}
        </span>
        {ITEM_QUALITIES.map((quality) => {
          const active = values.qualityValues.includes(quality);
          return (
            <Chip
              key={quality}
              active={active}
              onClick={() =>
                onChange({ qualityValues: toggleValue(values.qualityValues, quality) })
              }
              style={active ? { color: QUALITY_COLORS[quality] } : undefined}
            >
              {getQualityName(quality, locale)}
            </Chip>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 w-14 shrink-0 text-xs font-medium text-ink-soft">
          {t('items.filter.slot')}
        </span>
        {SLOT_CHIP_VALUES.map((slot) => (
          <Chip
            key={slot}
            active={values.slotValues.includes(slot)}
            onClick={() => onChange({ slotValues: toggleValue(values.slotValues, slot) })}
          >
            {getInventoryTypeName(slot, locale) || String(slot)}
          </Chip>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid grid-cols-2 gap-2">
          <Field label={t('items.filter.minIlvl')}>
            <TextInput
              type="number"
              min={0}
              max={999}
              value={values.minIlvl}
              onChange={(event) => onChange({ minIlvl: event.target.value })}
              placeholder="0"
            />
          </Field>
          <Field label={t('items.filter.maxIlvl')}>
            <TextInput
              type="number"
              min={0}
              max={999}
              value={values.maxIlvl}
              onChange={(event) => onChange({ maxIlvl: event.target.value })}
              placeholder="999"
            />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Field label={t('items.filter.minReqLevel')}>
            <TextInput
              type="number"
              min={0}
              max={80}
              value={values.minReqLevel}
              onChange={(event) => onChange({ minReqLevel: event.target.value })}
              placeholder="0"
            />
          </Field>
          <Field label={t('items.filter.maxReqLevel')}>
            <TextInput
              type="number"
              min={0}
              max={80}
              value={values.maxReqLevel}
              onChange={(event) => onChange({ maxReqLevel: event.target.value })}
              placeholder="80"
            />
          </Field>
        </div>

        <div className="flex flex-col gap-1.5 text-xs text-ink-soft">
          <span className="font-medium tracking-wide">{t('items.filter.side')}</span>
          <div className="flex flex-wrap gap-1.5">
            {SIDE_OPTIONS.map((opt) => (
              <Chip
                key={opt.value || 'all'}
                active={values.sideValue === opt.value}
                onClick={() => onChange({ sideValue: opt.value })}
              >
                {t(opt.labelKey)}
              </Chip>
            ))}
          </div>
        </div>
      </div>
    </FilterPanel>
  );
}
