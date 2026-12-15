import {
  ITEM_SIDES,
  ITEM_SORT_VALUES,
  QUALITY_NAMES_ZH,
  getItemClassNameZh,
  getItemSubTextZh,
  type ItemQuality,
  type ItemSide,
  type ItemSort,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { ItemLink } from '../../../components/tooltip/ItemLink';
import { qualityColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { ItemFilterBar, type ItemFilterValues } from '../components/ItemFilterBar';
import { useItems } from '../hooks';

const PAGE_SIZE = 20;

function parseOptionalInt(raw: string | null): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

/** URL 里的 CSV 多选（quality=4,5）→ 去重数字列表；非法片段忽略 */
function parseIntList(raw: string | null): number[] {
  if (!raw) return [];
  const values = raw
    .split(',')
    .map((part) => parseOptionalInt(part.trim()))
    .filter((value): value is number => value !== undefined);
  return [...new Set(values)];
}

function parseSort(raw: string | null): ItemSort {
  if (raw && (ITEM_SORT_VALUES as readonly string[]).includes(raw)) {
    return raw as ItemSort;
  }
  return '-ilvl';
}

function parseSide(raw: string | null): ItemSide | '' {
  return raw && (ITEM_SIDES as readonly string[]).includes(raw) ? (raw as ItemSide) : '';
}

export function ItemListPage() {
  usePageTitle('物品');
  const [params, setParams] = useSearchParams();

  const filterValues: ItemFilterValues = {
    q: params.get('q') ?? '',
    classValue: params.get('class') ?? '',
    subclassValue: params.get('subclass') ?? '',
    qualityValues: parseIntList(params.get('quality')),
    slotValues: parseIntList(params.get('slot')),
    minIlvl: params.get('minIlvl') ?? '',
    maxIlvl: params.get('maxIlvl') ?? '',
    minReqLevel: params.get('minReqLevel') ?? '',
    maxReqLevel: params.get('maxReqLevel') ?? '',
    sideValue: parseSide(params.get('side')),
    sort: parseSort(params.get('sort')),
  };

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    class: parseOptionalInt(filterValues.classValue),
    subclass: parseOptionalInt(filterValues.subclassValue),
    quality: filterValues.qualityValues.length > 0 ? [...filterValues.qualityValues] : undefined,
    slot: filterValues.slotValues.length > 0 ? [...filterValues.slotValues] : undefined,
    minIlvl: parseOptionalInt(filterValues.minIlvl),
    maxIlvl: parseOptionalInt(filterValues.maxIlvl),
    minReqLevel: parseOptionalInt(filterValues.minReqLevel),
    maxReqLevel: parseOptionalInt(filterValues.maxReqLevel),
    side: filterValues.sideValue || undefined,
    sort: filterValues.sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError } = useItems(queryParams);

  function updateFilters(patch: Partial<ItemFilterValues>) {
    const merged: ItemFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.classValue) next.set('class', merged.classValue);
    if (merged.subclassValue) next.set('subclass', merged.subclassValue);
    if (merged.qualityValues.length > 0) next.set('quality', merged.qualityValues.join(','));
    if (merged.slotValues.length > 0) next.set('slot', merged.slotValues.join(','));
    if (merged.minIlvl) next.set('minIlvl', merged.minIlvl);
    if (merged.maxIlvl) next.set('maxIlvl', merged.maxIlvl);
    if (merged.minReqLevel) next.set('minReqLevel', merged.minReqLevel);
    if (merged.maxReqLevel) next.set('maxReqLevel', merged.maxReqLevel);
    if (merged.sideValue) next.set('side', merged.sideValue);
    if (merged.sort !== '-ilvl') next.set('sort', merged.sort);
    setParams(next, { replace: true });
  }

  function resetFilters() {
    setParams({}, { replace: true });
  }

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) {
      next.delete('page');
    } else {
      next.set('page', String(nextPage));
    }
    setParams(next);
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold text-[#ffd100]">物品数据库</h1>
        {data && (
          <span className="text-xs text-[#a39f93]">
            共 {data.total.toLocaleString('zh-CN')} 件物品（第 {data.page} / {totalPages} 页）
          </span>
        )}
      </div>

      <ItemFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />

      {isPending && <p className="py-6 text-sm text-[#a39f93]">正在加载物品列表…</p>}

      {isError && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          物品列表加载失败，请确认筛选条件或稍后重试。
        </p>
      )}

      {data && data.items.length === 0 && (
        <p className="rounded border border-[#2a2d33] bg-[#12151a] p-6 text-center text-sm text-[#a39f93]">
          没有符合条件的物品。
        </p>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
                  <th className="px-3 py-2.5">名称</th>
                  <th className="px-3 py-2.5">类型 / 槽位</th>
                  <th className="px-3 py-2.5 text-right">装等</th>
                  <th className="px-3 py-2.5 text-right">需求</th>
                  <th className="px-3 py-2.5">品质</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => {
                  const subText =
                    getItemSubTextZh(item.itemClass, item.itemSubclass, item.inventoryType) ||
                    getItemClassNameZh(item.itemClass);
                  const qualityLabel =
                    QUALITY_NAMES_ZH[item.quality as ItemQuality] ?? String(item.quality);

                  return (
                    <tr
                      key={item.id}
                      className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                    >
                      <td className="px-3 py-2">
                        <ItemLink
                          id={item.id}
                          nameZh={item.nameZh}
                          quality={item.quality}
                          icon={item.icon}
                          showIcon
                        />
                      </td>
                      <td className="px-3 py-2 text-[#a39f93]">{subText || '—'}</td>
                      <td className="px-3 py-2 text-right font-mono text-[#ffd100]">
                        {item.itemLevel}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#a39f93]">
                        {item.requiredLevel > 0 ? item.requiredLevel : '—'}
                      </td>
                      <td
                        className="px-3 py-2 text-xs"
                        style={{ color: qualityColor(item.quality) }}
                      >
                        {qualityLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
              className="cursor-pointer rounded border border-[#2a2d33] bg-[#12151a] px-3 py-1.5 hover:border-[#ffd100] disabled:cursor-not-allowed disabled:opacity-40"
            >
              上一页
            </button>
            <span className="text-xs text-[#a39f93]">
              第 {data.page} / {totalPages} 页
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => goToPage(page + 1)}
              className="cursor-pointer rounded border border-[#2a2d33] bg-[#12151a] px-3 py-1.5 hover:border-[#ffd100] disabled:cursor-not-allowed disabled:opacity-40"
            >
              下一页
            </button>
          </div>
        </>
      )}
    </section>
  );
}
