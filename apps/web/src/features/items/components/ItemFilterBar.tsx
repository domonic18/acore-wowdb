import {
  INVENTORY_TYPE_NAMES_ZH,
  ITEM_CLASS_NAMES_ZH,
  ITEM_QUALITIES,
  ITEM_SUBCLASS_NAMES_ZH,
  QUALITY_NAMES_ZH,
  getItemSubclassNameZh,
  type ItemSort,
} from '@acore-wowdb/shared';

export interface ItemFilterValues {
  readonly q: string;
  readonly classValue: string;
  readonly subclassValue: string;
  readonly qualityValue: string;
  readonly slotValue: string;
  readonly minIlvl: string;
  readonly maxIlvl: string;
  readonly sort: ItemSort;
}

export interface ItemFilterBarProps {
  readonly values: ItemFilterValues;
  readonly onChange: (patch: Partial<ItemFilterValues>) => void;
  readonly onReset: () => void;
}

const SORT_OPTIONS: readonly { value: ItemSort; label: string }[] = [
  { value: '-ilvl', label: '物品等级（高→低）' },
  { value: 'ilvl', label: '物品等级（低→高）' },
  { value: '-quality', label: '品质（高→低）' },
  { value: 'quality', label: '品质（低→高）' },
  { value: '-requiredLevel', label: '需求等级（高→低）' },
  { value: 'name', label: '名称（A→Z）' },
  { value: 'id', label: 'ID（升序）' },
];

const CLASS_OPTIONS = Object.entries(ITEM_CLASS_NAMES_ZH).map(([key, label]) => ({
  value: key,
  label,
}));

const SLOT_OPTIONS = Object.entries(INVENTORY_TYPE_NAMES_ZH).map(([key, label]) => ({
  value: key,
  label,
}));

const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

export function ItemFilterBar({ values, onChange, onReset }: ItemFilterBarProps) {
  const classNum = values.classValue !== '' ? Number(values.classValue) : undefined;
  const subclassMap = classNum !== undefined ? ITEM_SUBCLASS_NAMES_ZH[classNum] : undefined;
  const subclassOptions = subclassMap
    ? Object.keys(subclassMap).map((key) => ({
        value: key,
        label: getItemSubclassNameZh(classNum as number, Number(key)) || subclassMap[Number(key)],
      }))
    : [];

  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>关键词 / ID</span>
          <input
            type="search"
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder="物品中文/英文名或 ID"
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>品质</span>
          <select
            value={values.qualityValue}
            onChange={(event) => onChange({ qualityValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">全部品质</option>
            {ITEM_QUALITIES.map((q) => (
              <option key={q} value={String(q)}>
                {QUALITY_NAMES_ZH[q]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>大类</span>
          <select
            value={values.classValue}
            onChange={(event) => onChange({ classValue: event.target.value, subclassValue: '' })}
            className={INPUT_CLASS}
          >
            <option value="">全部大类</option>
            {CLASS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>子类</span>
          <select
            value={values.subclassValue}
            disabled={subclassOptions.length === 0}
            onChange={(event) => onChange({ subclassValue: event.target.value })}
            className={`${INPUT_CLASS} disabled:opacity-50`}
          >
            <option value="">全部子类</option>
            {subclassOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>装备槽位</span>
          <select
            value={values.slotValue}
            onChange={(event) => onChange({ slotValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">全部槽位</option>
            {SLOT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
            <span>最低装等</span>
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
          <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
            <span>最高装等</span>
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

        <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>排序</span>
          <select
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as ItemSort })}
            className={INPUT_CLASS}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <button
            type="button"
            onClick={onReset}
            className="w-full cursor-pointer rounded border border-[#2a2d33] bg-[#1a1e25] px-3 py-1.5 text-sm text-[#e6e1d3] hover:border-[#ffd100] hover:text-[#ffd100]"
          >
            重置筛选
          </button>
        </div>
      </div>
    </div>
  );
}
