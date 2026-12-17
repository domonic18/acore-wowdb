import {
  QUEST_SIDE_NAMES_EN,
  QUEST_SIDE_NAMES_ZH,
  QUEST_SORT_VALUES,
  type QuestSide,
  type QuestSort,
} from '@acore-wowdb/shared';
import { X } from 'lucide-react';
import { useSearchParams } from 'react-router';

import { ListPageLayout } from '../../../components/ListPageLayout';
import { QuestLink } from '../../../components/tooltip/QuestLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { ZoneLink } from '../../../components/ZoneLink';
import { useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { QuestFilterBar, type QuestFilterValues } from '../components/QuestFilterBar';
import { SummaryBadges } from '../components/QuestBadges';
import { useQuests } from '../hooks';

const PAGE_SIZE = 20;

function parseOptionalInt(raw: string | null | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

function parseSort(raw: string | null): QuestSort {
  if (raw && (QUEST_SORT_VALUES as readonly string[]).includes(raw)) {
    return raw as QuestSort;
  }
  return 'id';
}

export function QuestListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('quests.title'));
  const [params, setParams] = useSearchParams();

  const filterValues: QuestFilterValues = {
    q: params.get('q') ?? '',
    categoryValue: params.get('category') ?? '',
    sideValue: params.get('side') ?? '',
    minLevel: params.get('minQuestLevel') ?? '',
    maxLevel: params.get('maxQuestLevel') ?? '',
    sort: parseSort(params.get('sort')),
  };
  const zoneId = parseOptionalInt(params.get('zoneId'));

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    category: parseOptionalInt(filterValues.categoryValue),
    zoneId,
    side: parseOptionalInt(filterValues.sideValue) as QuestSide | undefined,
    minQuestLevel: parseOptionalInt(filterValues.minLevel),
    maxQuestLevel: parseOptionalInt(filterValues.maxLevel),
    sort: filterValues.sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError, refetch } = useQuests(queryParams);
  const sideNames = locale === 'en-US' ? QUEST_SIDE_NAMES_EN : QUEST_SIDE_NAMES_ZH;

  function updateFilters(patch: Partial<QuestFilterValues>) {
    const merged: QuestFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.categoryValue) next.set('category', merged.categoryValue);
    if (merged.sideValue) next.set('side', merged.sideValue);
    if (merged.minLevel) next.set('minQuestLevel', merged.minLevel);
    if (merged.maxLevel) next.set('maxQuestLevel', merged.maxLevel);
    if (merged.sort !== 'id') next.set('sort', merged.sort);
    // 区域页带入的区域筛选不属于筛选栏控件，更新其他条件时原样保留
    if (zoneId !== undefined) next.set('zoneId', String(zoneId));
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
      title={t('quests.dbTitle')}
      summary={
        data ? tn('quests.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={
        <div className="space-y-3">
          <QuestFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />
          {zoneId !== undefined && (
            <div className="flex items-center gap-2 rounded-panel border border-gold/30 bg-gold/5 px-3 py-2 text-xs text-ink-soft">
              <span>{t('quests.zoneFilter', { zone: `#${zoneId}` })}</span>
              <button
                type="button"
                aria-label={t('quests.zoneFilterClear')}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  next.delete('zoneId');
                  next.delete('page');
                  setParams(next, { replace: true });
                }}
                className="inline-flex cursor-pointer items-center rounded border border-edge px-1.5 py-0.5 text-ink-soft transition-colors hover:border-gold hover:text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                <X size={12} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('quests.loading')}
      errorText={t('quests.loadFailed')}
      emptyText={t('quests.empty')}
      onRetry={() => void refetch()}
      onClearFilters={resetFilters}
      page={page}
      totalPages={totalPages}
      onPageChange={goToPage}
    >
      {data && data.items.length > 0 && (
        <DataTable
          columns={[
            { label: t('quests.col.name') },
            { label: t('quests.col.level'), align: 'right' },
            { label: t('quests.col.reqLevel'), align: 'right' },
            { label: t('quests.col.side') },
            { label: t('quests.col.category') },
            { label: t('quests.col.type') },
          ]}
        >
          {data.items.map((quest) => (
            <tr key={quest.id} className={TR_CLASS}>
              <td className={TD_NAME_CLASS}>
                <span className="inline-flex flex-wrap items-center gap-2">
                  <QuestLink id={quest.id} nameZh={quest.titleZh} nameEn={quest.titleEn} />
                  <SummaryBadges quest={quest} />
                </span>
                <span className="ml-2 font-mono text-xs text-ink-muted">#{quest.id}</span>
              </td>
              <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                {quest.questLevel > 0 ? quest.questLevel : t('quests.level.dynamic')}
              </td>
              <td className={`${TD_CLASS} text-right font-mono`}>
                {quest.minLevel > 80 ? '—' : quest.minLevel}
              </td>
              <td className={TD_CLASS}>{sideNames[quest.side]}</td>
              <td className={TD_CLASS}>
                {quest.zoneOrSort >= 0 ? (
                  <ZoneLink
                    id={quest.zoneOrSort}
                    nameZh={quest.zoneNameZh || `#${quest.zoneOrSort}`}
                    nameEn={quest.zoneNameEn}
                  />
                ) : (
                  <span>{quest.sortNameZh || `#${-quest.zoneOrSort}`}</span>
                )}
              </td>
              <td className={TD_CLASS}>{quest.typeNameZh || '—'}</td>
            </tr>
          ))}
        </DataTable>
      )}
    </ListPageLayout>
  );
}
