import {
  ZONE_SORT_VALUES,
  ZONE_TYPES,
  getExpansionName,
  getZoneTypeName,
  type ZoneSort,
  type ZoneType,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { ZoneLink } from '../../../components/ZoneLink';
import { useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { ZoneFilterBar, type ZoneFilterValues } from '../components/ZoneFilterBar';
import { useZones } from '../hooks';

const PAGE_SIZE = 20;

function parseOptionalInt(raw: string | null): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

function parseSort(raw: string | null): ZoneSort {
  if (raw && (ZONE_SORT_VALUES as readonly string[]).includes(raw)) {
    return raw as ZoneSort;
  }
  return 'id';
}

function parseType(raw: string | null): ZoneType | '' {
  if (raw && (ZONE_TYPES as readonly string[]).includes(raw)) {
    return raw as ZoneType;
  }
  return '';
}

function formatLevelRange(minLevel: number, maxLevel: number): string {
  if (maxLevel <= 0) return '—';
  return minLevel === maxLevel ? String(maxLevel) : `${minLevel} - ${maxLevel}`;
}

export function ZoneListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('zones.title'));
  const [params, setParams] = useSearchParams();

  const filterValues: ZoneFilterValues = {
    q: params.get('q') ?? '',
    typeValue: parseType(params.get('type')),
    expansionValue: params.get('expansion') ?? '',
    topOnly: params.get('topOnly') === '1',
    sort: parseSort(params.get('sort')),
  };

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    type: filterValues.typeValue || undefined,
    expansion: parseOptionalInt(filterValues.expansionValue),
    topOnly: filterValues.topOnly || undefined,
    sort: filterValues.sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError } = useZones(queryParams);

  function updateFilters(patch: Partial<ZoneFilterValues>) {
    const merged: ZoneFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.typeValue) next.set('type', merged.typeValue);
    if (merged.expansionValue) next.set('expansion', merged.expansionValue);
    if (merged.topOnly) next.set('topOnly', '1');
    if (merged.sort !== 'id') next.set('sort', merged.sort);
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
        <h1 className="text-xl font-bold text-[#ffd100]">{t('zones.dbTitle')}</h1>
        {data && (
          <span className="text-xs text-[#a39f93]">
            {tn('zones.summary', data.total, { page: data.page, pages: totalPages })}
          </span>
        )}
      </div>

      <ZoneFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />

      {isPending && <p className="py-6 text-sm text-[#a39f93]">{t('zones.loading')}</p>}

      {isError && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          {t('zones.loadFailed')}
        </p>
      )}

      {data && data.items.length === 0 && (
        <p className="rounded border border-[#2a2d33] bg-[#12151a] p-6 text-center text-sm text-[#a39f93]">
          {t('zones.empty')}
        </p>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
                  <th className="px-3 py-2.5">{t('zones.col.name')}</th>
                  <th className="px-3 py-2.5">{t('zones.col.type')}</th>
                  <th className="px-3 py-2.5 text-right">{t('zones.col.level')}</th>
                  <th className="px-3 py-2.5">{t('zones.col.expansion')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((zone) => (
                  <tr
                    key={zone.id}
                    className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                  >
                    <td className="px-3 py-2">
                      <ZoneLink id={zone.id} nameZh={zone.nameZh} nameEn={zone.nameEn} />
                      <span className="ml-2 font-mono text-xs text-[#7d7a70]">#{zone.id}</span>
                    </td>
                    <td className="px-3 py-2 text-[#a39f93]">
                      {getZoneTypeName(zone.zoneType, locale)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#ffd100]">
                      {formatLevelRange(zone.minLevel, zone.maxLevel)}
                    </td>
                    <td className="px-3 py-2 text-xs text-[#a39f93]">
                      {getExpansionName(zone.expansion, locale) || '—'}
                    </td>
                  </tr>
                ))}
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
