import { CREATURE_RANK_NAMES_ZH, type NpcSort } from '@acore-wowdb/shared';

export interface NpcFilterValues {
  readonly q: string;
  readonly rankValue: string;
  readonly isBoss: boolean;
  readonly minLevel: string;
  readonly maxLevel: string;
  readonly sort: NpcSort;
}

export interface NpcFilterBarProps {
  readonly values: NpcFilterValues;
  readonly onChange: (patch: Partial<NpcFilterValues>) => void;
  readonly onReset: () => void;
}

const SORT_OPTIONS: readonly { value: NpcSort; label: string }[] = [
  { value: '-level', label: '等级（高→低）' },
  { value: 'level', label: '等级（低→高）' },
  { value: 'name', label: '名称（A→Z）' },
  { value: '-name', label: '名称（Z→A）' },
  { value: 'id', label: 'ID（升序）' },
  { value: '-id', label: 'ID（降序）' },
];

// 类型 / 家族的名称真相源在 DBC，待字典表接入后再提供下拉筛选
const RANK_OPTIONS = Object.entries(CREATURE_RANK_NAMES_ZH).map(([key, label]) => ({
  value: key,
  label,
}));

const INPUT_CLASS =
  'rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1.5 text-sm text-[#e6e1d3] outline-none focus:border-[#ffd100]';

export function NpcFilterBar({ values, onChange, onReset }: NpcFilterBarProps) {
  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>关键词 / ID</span>
          <input
            type="search"
            value={values.q}
            onChange={(event) => onChange({ q: event.target.value })}
            placeholder="NPC 中文/英文名或 ID"
            className={INPUT_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>精英类型</span>
          <select
            value={values.rankValue}
            onChange={(event) => onChange({ rankValue: event.target.value })}
            className={INPUT_CLASS}
          >
            <option value="">全部类型</option>
            {RANK_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
            <span>最低等级</span>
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
          <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
            <span>最高等级</span>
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

        <label className="flex flex-col gap-1 text-xs text-[#a39f93]">
          <span>排序</span>
          <select
            value={values.sort}
            onChange={(event) => onChange({ sort: event.target.value as NpcSort })}
            className={INPUT_CLASS}
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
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
          仅首领
        </label>

        <div className="flex items-end sm:col-span-2 lg:col-span-3">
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
