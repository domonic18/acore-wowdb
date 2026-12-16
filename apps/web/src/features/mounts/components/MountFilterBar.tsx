import {
  getMountTypeName,
  ITEM_SIDES,
  MOUNT_TYPES,
  type ItemSide,
  type MountSort,
} from '@acore-wowdb/shared';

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

const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

const LABEL_CLASS = 'flex flex-col gap-1 text-xs text-[#a39f93]';

const RESET_BUTTON_CLASS =
  'w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]';

export function MountFilterBar({ values, onChange, onReset }: MountFilterBarProps) {
  const { locale, t } = useLocale();

  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={LABEL_CLASS}>
          <span>{t('mounts.filter.keyword')}</span>
          <input
            type="search"
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder={t('mounts.filter.keywordPlaceholder')}
            className={INPUT_CLASS}
          />
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('mounts.filter.type')}</span>
          <select
            value={values.typeValue}
            onChange={(event) => onChange({ typeValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('mounts.filter.typeAny')}</option>
            {MOUNT_TYPES.map((mountType) => (
              <option key={mountType} value={mountType}>
                {getMountTypeName(mountType, locale)}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('mounts.filter.side')}</span>
          <select
            value={values.sideValue}
            onChange={(event) => onChange({ sideValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">{t('mounts.filter.sideAny')}</option>
            {ITEM_SIDES.map((side) => (
              <option key={side} value={side}>
                {t(SIDE_LABEL_KEYS[side])}
              </option>
            ))}
          </select>
        </label>

        <label className={LABEL_CLASS}>
          <span>{t('mounts.filter.sort')}</span>
          <select
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as MountSort })}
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
            {t('mounts.filter.reset')}
          </button>
        </div>
      </div>
    </div>
  );
}
