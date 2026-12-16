import {
  NPC_SORT_VALUES,
  getCreatureRankName,
  getNpcFlagLabels,
  type NpcSort,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { NpcLink } from '../../../components/tooltip/NpcLink';
import { LIST_SEPARATOR, useLocale } from '../../../lib/i18n';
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
  const { locale, t, tn } = useLocale();
  usePageTitle(t('npcs.title'));
  const [params, setParams] = useSearchParams();

  const filterValues: NpcFilterValues = {
    q: params.get('q') ?? '',
    rankValue: params.get('rank') ?? '',
    isBoss: params.get('isBoss') === '1',
    minLevel: params.get('minLevel') ?? '',
    maxLevel: params.get('maxLevel') ?? '',
    sideValue: params.get('side') ?? '',
    sort: parseSort(params.get('sort')),
  };

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    rank: parseOptionalInt(filterValues.rankValue),
    minLevel: parseOptionalInt(filterValues.minLevel),
    maxLevel: parseOptionalInt(filterValues.maxLevel),
    isBoss: filterValues.isBoss || undefined,
    side: parseOptionalInt(filterValues.sideValue),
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
    if (merged.sideValue) next.set('side', merged.sideValue);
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
        <h1 className="text-xl font-bold text-[#ffd100]">{t('npcs.dbTitle')}</h1>
        {data && (
          <span className="text-xs text-[#a39f93]">
            {tn('npcs.summary', data.total, { page: data.page, pages: totalPages })}
          </span>
        )}
      </div>

      <NpcFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />

      {isPending && <p className="py-6 text-sm text-[#a39f93]">{t('npcs.loading')}</p>}

      {isError && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          {t('npcs.loadFailed')}
        </p>
      )}

      {data && data.items.length === 0 && (
        <p className="rounded border border-[#2a2d33] bg-[#12151a] p-6 text-center text-sm text-[#a39f93]">
          {t('npcs.empty')}
        </p>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
                  <th className="px-3 py-2.5">{t('npcs.col.name')}</th>
                  <th className="px-3 py-2.5 text-right">{t('npcs.col.level')}</th>
                  <th className="px-3 py-2.5">{t('npcs.col.rank')}</th>
                  <th className="px-3 py-2.5">{t('npcs.col.type')}</th>
                  <th className="px-3 py-2.5">{t('npcs.col.flags')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((npc) => {
                  const flagLabels = getNpcFlagLabels(npc.npcFlags, locale);
                  const subName =
                    locale === 'en-US' && npc.subNameEn !== '' ? npc.subNameEn : npc.subNameZh;
                  return (
                    <tr
                      key={npc.id}
                      className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                    >
                      <td className="px-3 py-2">
                        <NpcLink
                          id={npc.id}
                          nameZh={npc.nameZh}
                          nameEn={npc.nameEn}
                          rankType={npc.rankType}
                          icon={npc.icon}
                          showIcon
                        />
                        {subName && (
                          <span className="ml-2 text-xs text-[#ffd100]">&lt;{subName}&gt;</span>
                        )}
                        {npc.isBoss && (
                          <span className="ml-2 rounded border border-[#664d1f] bg-[#2a2110] px-1.5 py-0.5 text-[11px] text-[#ffd100]">
                            {t('common.boss')}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[#ffd100]">
                        {formatLevelRange(npc.minLevel, npc.maxLevel)}
                      </td>
                      <td className="px-3 py-2 text-xs" style={{ color: rankColor(npc.rankType) }}>
                        {npc.rankType > 0 ? getCreatureRankName(npc.rankType, locale) : '—'}
                      </td>
                      <td className="px-3 py-2 text-[#a39f93]">
                        {npc.typeNameZh || '—'}
                        {npc.familyNameZh && (
                          <span className="ml-1 text-xs text-[#7d7a70]">· {npc.familyNameZh}</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs text-[#1eff00]">
                        {flagLabels.length > 0 ? flagLabels.join(LIST_SEPARATOR[locale]) : '—'}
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
              {t('common.prevPage')}
            </button>
            <span className="text-xs text-[#a39f93]">
              {t('common.pageStatus', { page: data.page, pages: totalPages })}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => goToPage(page + 1)}
              className="cursor-pointer rounded border border-[#2a2d33] bg-[#12151a] px-3 py-1.5 hover:border-[#ffd100] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t('common.nextPage')}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
