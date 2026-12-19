import {
  CREATURE_RANK_NAMES_EN,
  CREATURE_RANK_NAMES_ZH,
  pickNameTable,
  SIDE_NAMES_EN,
  SIDE_NAMES_ZH,
  type Locale,
  type NpcSort,
} from '@acore-wowdb/shared';
import { Search } from 'lucide-react';

import { Checkbox } from '../../../components/ui/Checkbox';
import { Field } from '../../../components/ui/Field';
import { FilterPanel } from '../../../components/ui/FilterPanel';
import { SelectField } from '../../../components/ui/SelectField';
import { TextInput } from '../../../components/ui/TextInput';
import { type MessageKey, pickText, useLocale } from '../../../lib/i18n';
import { CREATURE_FAMILIES, CREATURE_TYPES, type NavRef } from '../../../lib/nav-data';

export interface NpcFilterValues {
  readonly q: string;
  /** 生物类型（CreatureType.dbc）；野兽家族筛选只在 type=1 下有效 */
  readonly typeValue: string;
  readonly familyValue: string;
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

function buildRankOptions(locale: Locale): { value: string; label: string }[] {
  const table = pickNameTable(CREATURE_RANK_NAMES_ZH, CREATURE_RANK_NAMES_EN, locale);
  return Object.entries(table).map(([key, label]) => ({ value: key, label }));
}

function buildSideOptions(locale: Locale): { value: string; label: string }[] {
  const table = pickNameTable(SIDE_NAMES_ZH, SIDE_NAMES_EN, locale);
  return [1, 2, 3].map((side) => ({ value: String(side), label: table[side] ?? String(side) }));
}

const refOptions = (refs: readonly NavRef[], locale: Locale): { value: string; label: string }[] =>
  refs.map((ref) => ({ value: String(ref.id), label: pickText(ref.label, locale) }));

/** 生物类型 / 家族名取自菜单静态表（CreatureTypeFamily.dbc 的 3.3.5a 固定分类） */
export function NpcFilterBar({ values, onChange, onReset }: NpcFilterBarProps) {
  const { locale, t } = useLocale();
  const isBeast = values.typeValue === '1';
  const activeCount =
    (values.q.trim() !== '' ? 1 : 0) +
    (values.typeValue !== '' ? 1 : 0) +
    (values.familyValue !== '' ? 1 : 0) +
    (values.rankValue !== '' ? 1 : 0) +
    (values.isBoss ? 1 : 0) +
    (values.minLevel !== '' ? 1 : 0) +
    (values.maxLevel !== '' ? 1 : 0) +
    (values.sideValue !== '' ? 1 : 0) +
    (values.sort !== '-level' ? 1 : 0);

  return (
    <FilterPanel activeCount={activeCount} onReset={onReset} resetLabel={t('npcs.filter.reset')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('npcs.filter.keyword')}>
          <TextInput
            type="search"
            icon={<Search size={14} aria-hidden="true" />}
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('npcs.filter.keywordPlaceholder')}
            onClear={() => onChange({ q: '' })}
            clearLabel={t('common.clear')}
          />
        </Field>

        <Field label={t('npcs.filter.creatureType')}>
          <SelectField
            value={values.typeValue}
            onChange={(event) =>
              onChange(
                event.target.value === '1'
                  ? { typeValue: event.target.value }
                  : { typeValue: event.target.value, familyValue: '' },
              )
            }
          >
            <option value="">{t('npcs.filter.creatureTypeAny')}</option>
            {refOptions(CREATURE_TYPES, locale).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('npcs.filter.family')}>
          <SelectField
            value={isBeast ? values.familyValue : ''}
            disabled={!isBeast}
            onChange={(event) => onChange({ familyValue: event.target.value })}
          >
            <option value="">{t('npcs.filter.familyAny')}</option>
            {refOptions(CREATURE_FAMILIES, locale).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('npcs.filter.rank')}>
          <SelectField
            value={values.rankValue}
            onChange={(event) => onChange({ rankValue: event.target.value })}
          >
            <option value="">{t('npcs.filter.rankAny')}</option>
            {buildRankOptions(locale).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectField>
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label={t('npcs.filter.minLevel')}>
            <TextInput
              type="number"
              min={1}
              max={255}
              value={values.minLevel}
              onChange={(event) => onChange({ minLevel: event.target.value })}
              placeholder="1"
            />
          </Field>
          <Field label={t('npcs.filter.maxLevel')}>
            <TextInput
              type="number"
              min={1}
              max={255}
              value={values.maxLevel}
              onChange={(event) => onChange({ maxLevel: event.target.value })}
              placeholder="255"
            />
          </Field>
        </div>

        <Field label={t('npcs.filter.side')}>
          <SelectField
            value={values.sideValue}
            onChange={(event) => onChange({ sideValue: event.target.value })}
          >
            <option value="">{t('npcs.filter.sideAny')}</option>
            {buildSideOptions(locale).map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('npcs.filter.sort')}>
          <SelectField
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as NpcSort })}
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
            label={t('npcs.filter.bossOnly')}
            checked={values.isBoss}
            onChange={(event) => onChange({ isBoss: event.target.checked })}
          />
        </div>
      </div>
    </FilterPanel>
  );
}
