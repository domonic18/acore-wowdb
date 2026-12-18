import {
  PAGINATION,
  pickNameTable,
  QUEST_SIDE_NAMES_EN,
  QUEST_SIDE_NAMES_ZH,
  QUEST_SORT_VALUES,
  type QuestSide,
} from '@acore-wowdb/shared';

import { ActiveFilterBanner } from '../../../components/ActiveFilterBanner';
import { ListPageLayout } from '../../../components/ListPageLayout';
import { QuestLink } from '../../../components/tooltip/QuestLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { ZoneLink } from '../../../components/ZoneLink';
import { pickText, useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { useListUrlState } from '../../../lib/list-url-state';
import { findNavZone } from '../../../lib/nav-data';
import { parseEnum, parseOptionalInt, parsePage } from '../../../lib/url-params';
import { usePageTitle } from '../../../lib/use-page-title';
import { QuestFilterBar, type QuestFilterValues } from '../components/QuestFilterBar';
import { SummaryBadges } from '../components/QuestBadges';
import { useQuests } from '../hooks';

export function QuestListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('quests.title'));
  const { params, update, reset, setPage, remove } = useListUrlState();

  const filterValues: QuestFilterValues = {
    q: params.get('q') ?? '',
    categoryValue: params.get('category') ?? '',
    sideValue: params.get('side') ?? '',
    minLevel: params.get('minQuestLevel') ?? '',
    maxLevel: params.get('maxQuestLevel') ?? '',
    sort: parseEnum(params.get('sort'), QUEST_SORT_VALUES, 'id'),
  };
  const zoneId = parseOptionalInt(params.get('zoneId'));

  const page = parsePage(params.get('page'));

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    category: parseOptionalInt(filterValues.categoryValue),
    zoneId,
    side: parseOptionalInt(filterValues.sideValue) as QuestSide | undefined,
    minQuestLevel: parseOptionalInt(filterValues.minLevel),
    maxQuestLevel: parseOptionalInt(filterValues.maxLevel),
    sort: filterValues.sort,
    page,
    pageSize: PAGINATION.defaultPageSize,
  };

  const { data, isPending, isError, refetch } = useQuests(queryParams);
  const sideNames = pickNameTable(QUEST_SIDE_NAMES_ZH, QUEST_SIDE_NAMES_EN, locale);
  const zoneFilterName = (() => {
    if (zoneId === undefined) return '';
    const zone = findNavZone(zoneId);
    return zone === undefined ? `#${zoneId}` : pickText(zone.label, locale);
  })();

  function updateFilters(patch: Partial<QuestFilterValues>) {
    const merged: QuestFilterValues = { ...filterValues, ...patch };
    update(
      {
        q: merged.q,
        category: merged.categoryValue,
        side: merged.sideValue,
        minQuestLevel: merged.minLevel,
        maxQuestLevel: merged.maxLevel,
        sort: merged.sort,
        // 区域页带入的区域筛选不属于筛选栏控件，更新其他条件时原样保留
        zoneId: zoneId !== undefined ? String(zoneId) : undefined,
      },
      { sort: 'id' },
    );
  }

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;

  return (
    <ListPageLayout
      title={t('quests.dbTitle')}
      summary={
        data ? tn('quests.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={
        <div className="space-y-3">
          <QuestFilterBar values={filterValues} onChange={updateFilters} onReset={reset} />
          {zoneFilterName !== '' && (
            <ActiveFilterBanner
              text={t('quests.zoneFilter', { zone: zoneFilterName })}
              onClear={() => remove(['zoneId'])}
              clearLabel={t('quests.zoneFilterClear')}
            />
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
      onClearFilters={reset}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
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
