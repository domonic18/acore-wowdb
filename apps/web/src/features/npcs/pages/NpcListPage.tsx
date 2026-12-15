import {
  CREATURE_RANK_NAMES_ZH,
  NPC_SORT_VALUES,
  getNpcFlagLabelsZh,
  type NpcSort,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { NpcLink } from '../../../components/tooltip/NpcLink';
import { rankColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { NpcFilterBar, type NpcFilterValues } from '../components/NpcFilterBar';
import { useNpcs } from '../hooks';

const PAGE_SIZE = 20;

function parseOptionalInt(raw: string | null): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

function parseSort(raw: string | null): NpcSort {
  if (raw && (NPC_SORT_VALUES as readonly string[]).includes(raw)) {
    return raw as NpcSort;
  }
  return '-level';
}

function formatLevelRange(minLevel: number, maxLevel: number): string {
  return minLevel === maxLevel ? String(maxLevel) : `${minLevel} - ${maxLevel}`;
}

export function NpcListPage() {
  usePageTitle('NPC');
  const [params, setParams] = useSearchParams();

  const filterValues: NpcFilterValues = {
    q: params.get('q') ?? '',
    rankValue: params.get('rank') ?? '',
    isBoss: params.get('isBoss') === '1',
    minLevel: params.get('minLevel') ?? '',
    maxLevel: params.get('maxLevel') ?? '',
    sort: parseSort(params.get('sort')),
  };

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    rank: parseOptionalInt(filterValues.rankValue),
    minLevel: parseOptionalInt(filterValues.minLevel),
    maxLevel: parseOptionalInt(filterValues.maxLevel),
    isBoss: filterValues.isBoss || undefined,
    sort: filterValues.sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError } = useNpcs(queryParams);

  function updateFilters(patch: Partial<NpcFilterValues>) {
    const merged: NpcFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.rankValue) next.set('rank', merged.rankValue);
    if (merged.isBoss) next.set('isBoss', '1');
    if (merged.minLevel) next.set('minLevel', merged.minLevel);
    if (merged.maxLevel) next.set('maxLevel', merged.maxLevel);
    if (merged.sort !== '-level') next.set('sort', merged.sort);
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
        <h1 className="text-xl font-bold text-[#ffd100]">NPC 数据库</h1>
        {data && (
          <span className="text-xs text-[#a39f93]">
            共 {data.total.toLocaleString('zh-CN')} 个 NPC（第 {data.page} / {totalPages} 页）
          </span>
        )}
      </div>

      <NpcFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />

      {isPending && <p className="py-6 text-sm text-[#a39f93]">正在加载 NPC 列表…</p>}

      {isError && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          NPC 列表加载失败，请确认筛选条件或稍后重试。
        </p>
      )}

      {data && data.items.length === 0 && (
        <p className="rounded border border-[#2a2d33] bg-[#12151a] p-6 text-center text-sm text-[#a39f93]">
          没有符合条件的 NPC。
        </p>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
                  <th className="px-3 py-2.5">名称</th>
                  <th className="px-3 py-2.5 text-right">等级</th>
                  <th className="px-3 py-2.5">精英</th>
                  <th className="px-3 py-2.5">类型</th>
                  <th className="px-3 py-2.5">职能</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((npc) => {
                  const flagLabels = getNpcFlagLabelsZh(npc.npcFlags);
                  return (
                    <tr
                      key={npc.id}
                      className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                    >
                      <td className="px-3 py-2">
                        <NpcLink
                          id={npc.id}
                          nameZh={npc.nameZh}
                          rankType={npc.rankType}
                          icon={npc.icon}
                          showIcon
                        />
                        {npc.subNameZh && (
                          <span className="ml-2 text-xs text-[#ffd100]">
                            &lt;{npc.subNameZh}&gt;
                          </span>
                        )}
                        {npc.isBoss && (
                          <span className="ml-2 rounded border border-[#664d1f] bg-[#2a2110] px-1.5 py-0.5 text-[11px] text-[#ffd100]">
                            首领
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#ffd100]">
                        {formatLevelRange(npc.minLevel, npc.maxLevel)}
                      </td>
                      <td className="px-3 py-2 text-xs" style={{ color: rankColor(npc.rankType) }}>
                        {npc.rankType > 0 ? CREATURE_RANK_NAMES_ZH[npc.rankType] : '—'}
                      </td>
                      <td className="px-3 py-2 text-[#a39f93]">
                        {npc.typeNameZh || '—'}
                        {npc.familyNameZh && (
                          <span className="ml-1 text-xs text-[#7d7a70]">· {npc.familyNameZh}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs text-[#1eff00]">
                        {flagLabels.length > 0 ? flagLabels.join('、') : '—'}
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
