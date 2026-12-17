import {
  NPC_SORT_VALUES,
  getCreatureRankName,
  getNpcFlagLabels,
  type NpcSort,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { BossBadge, NpcRankIcon } from '../../../components/NpcRankIcon';
import { ListPageLayout } from '../../../components/ListPageLayout';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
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
    typeValue: params.get('type') ?? '',
    familyValue: params.get('family') ?? '',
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
    type: parseOptionalInt(filterValues.typeValue),
    family: parseOptionalInt(filterValues.familyValue),
    rank: parseOptionalInt(filterValues.rankValue),
    minLevel: parseOptionalInt(filterValues.minLevel),
    maxLevel: parseOptionalInt(filterValues.maxLevel),
    isBoss: filterValues.isBoss || undefined,
    side: parseOptionalInt(filterValues.sideValue),
    sort: filterValues.sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError, refetch } = useNpcs(queryParams);

  function updateFilters(patch: Partial<NpcFilterValues>) {
    const merged: NpcFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.typeValue) next.set('type', merged.typeValue);
    if (merged.familyValue) next.set('family', merged.familyValue);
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
    <ListPageLayout
      title={t('npcs.dbTitle')}
      summary={
        data ? tn('npcs.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={
        <NpcFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('npcs.loading')}
      errorText={t('npcs.loadFailed')}
      emptyText={t('npcs.empty')}
      onRetry={() => void refetch()}
      onClearFilters={resetFilters}
      page={page}
      totalPages={totalPages}
      onPageChange={goToPage}
    >
      {data && data.items.length > 0 && (
        <DataTable
          columns={[
            { label: t('npcs.col.name') },
            { label: t('npcs.col.level'), align: 'right' },
            { label: t('npcs.col.rank') },
            { label: t('npcs.col.type') },
            { label: t('npcs.col.flags') },
          ]}
        >
          {data.items.map((npc) => {
            const flagLabels = getNpcFlagLabels(npc.npcFlags, locale);
            const subName =
              locale === 'en-US' && npc.subNameEn !== '' ? npc.subNameEn : npc.subNameZh;
            return (
              <tr key={npc.id} className={TR_CLASS}>
                <td className={TD_NAME_CLASS}>
                  <NpcLink
                    id={npc.id}
                    nameZh={npc.nameZh}
                    nameEn={npc.nameEn}
                    rankType={npc.rankType}
                    icon={npc.icon}
                    showIcon
                  />
                  {subName && <span className="ml-2 text-xs text-gold">&lt;{subName}&gt;</span>}
                  {npc.isBoss && <BossBadge className="ml-2" />}
                </td>
                <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                  {formatLevelRange(npc.minLevel, npc.maxLevel)}
                </td>
                <td className={TD_CLASS}>
                  {npc.rankType > 0 ? (
                    <span
                      className="inline-flex items-center gap-1.5"
                      style={{ color: rankColor(npc.rankType) }}
                    >
                      <NpcRankIcon rankType={npc.rankType} />
                      {getCreatureRankName(npc.rankType, locale)}
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className={TD_CLASS}>
                  {npc.typeNameZh || '—'}
                  {npc.familyNameZh && (
                    <span className="ml-1 text-xs text-ink-muted">· {npc.familyNameZh}</span>
                  )}
                </td>
                <td className={`${TD_CLASS} text-xs text-success`}>
                  {flagLabels.length > 0 ? flagLabels.join(LIST_SEPARATOR[locale]) : '—'}
                </td>
              </tr>
            );
          })}
        </DataTable>
      )}
    </ListPageLayout>
  );
}
