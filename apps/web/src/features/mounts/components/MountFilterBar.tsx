import {
  getMountTypeName,
  ITEM_SIDES,
  MOUNT_TYPES,
  type ItemSide,
  type MountSort,
} from '@acore-wowdb/shared';
import { Search } from 'lucide-react';

import { Field } from '../../../components/ui/Field';
import { FilterPanel } from '../../../components/ui/FilterPanel';
import { SelectField } from '../../../components/ui/SelectField';
import { TextInput } from '../../../components/ui/TextInput';
import { type MessageKey, useLocale } from '../../../lib/i18n';

export interface MountFilterValues {
  readonly q: string;
  readonly typeValue: string;
  readonly sideValue: string;
  readonly sort: MountSort;
}

export interface MountFilterBarProps {
  readonly values: MountFilterValues;
  readonly onChange: (patch: Partial<MountFilterValues>) => void;
  readonly onReset: () => void;
}

const SORT_OPTIONS: readonly { value: MountSort; labelKey: MessageKey }[] = [
  { value: 'id', labelKey: 'mounts.sort.idAsc' },
  { value: '-id', labelKey: 'mounts.sort.idDesc' },
  { value: 'name', labelKey: 'mounts.sort.nameAsc' },
  { value: '-name', labelKey: 'mounts.sort.nameDesc' },
  { value: 'speed', labelKey: 'mounts.sort.speedAsc' },
  { value: '-speed', labelKey: 'mounts.sort.speedDesc' },
];

const SIDE_LABEL_KEYS: Readonly<Record<ItemSide, MessageKey>> = {
  alliance: 'mounts.side.alliance',
  horde: 'mounts.side.horde',
  both: 'mounts.side.both',
};

export function MountFilterBar({ values, onChange, onReset }: MountFilterBarProps) {
  const { locale, t } = useLocale();
  const activeCount =
    (values.q.trim() !== '' ? 1 : 0) +
    (values.typeValue !== '' ? 1 : 0) +
    (values.sideValue !== '' ? 1 : 0) +
    (values.sort !== 'id' ? 1 : 0);

  return (
    <FilterPanel activeCount={activeCount} onReset={onReset} resetLabel={t('mounts.filter.reset')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('mounts.filter.keyword')}>
          <TextInput
            type="search"
            icon={<Search size={14} aria-hidden="true" />}
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('mounts.filter.keywordPlaceholder')}
            onClear={() => onChange({ q: '' })}
            clearLabel={t('common.clear')}
          />
        </Field>

        <Field label={t('mounts.filter.type')}>
          <SelectField
            value={values.typeValue}
            onChange={(event) => onChange({ typeValue: event.target.value })}
          >
            <option value="">{t('mounts.filter.typeAny')}</option>
            {MOUNT_TYPES.map((mountType) => (
              <option key={mountType} value={mountType}>
                {getMountTypeName(mountType, locale)}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('mounts.filter.side')}>
          <SelectField
            value={values.sideValue}
            onChange={(event) => onChange({ sideValue: event.target.value })}
          >
            <option value="">{t('mounts.filter.sideAny')}</option>
            {ITEM_SIDES.map((side) => (
              <option key={side} value={side}>
                {t(SIDE_LABEL_KEYS[side])}
              </option>
            ))}
          </SelectField>
        </Field>

        <Field label={t('mounts.filter.sort')}>
          <SelectField
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as MountSort })}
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
