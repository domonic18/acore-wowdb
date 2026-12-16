import {
  QUEST_SIDE_NAMES_EN,
  QUEST_SIDE_NAMES_ZH,
  QUEST_SORT_VALUES,
  type QuestSide,
  type QuestSort,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { QuestLink } from '../../../components/tooltip/QuestLink';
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

  const { data, isPending, isError } = useQuests(queryParams);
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
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold text-[#ffd100]">{t('quests.dbTitle')}</h1>
        {data && (
          <span className="text-xs text-[#a39f93]">
            {tn('quests.summary', data.total, { page: data.page, pages: totalPages })}
          </span>
        )}
      </div>

      <QuestFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />

      {zoneId !== undefined && (
        <p className="flex items-center gap-2 text-xs text-[#a39f93]">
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
            className="cursor-pointer rounded border border-[#2a2d33] px-1.5 py-0.5 text-[#a39f93] hover:border-[#ffd100] hover:text-[#ffd100]"
          >
            ✕
          </button>
        </p>
      )}

      {isPending && <p className="py-6 text-sm text-[#a39f93]">{t('quests.loading')}</p>}

      {isError && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          {t('quests.loadFailed')}
        </p>
      )}

      {data && data.items.length === 0 && (
        <p className="rounded border border-[#2a2d33] bg-[#12151a] p-6 text-center text-sm text-[#a39f93]">
          {t('quests.empty')}
        </p>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
                  <th className="px-3 py-2.5">{t('quests.col.name')}</th>
                  <th className="px-3 py-2.5 text-right">{t('quests.col.level')}</th>
                  <th className="px-3 py-2.5 text-right">{t('quests.col.reqLevel')}</th>
                  <th className="px-3 py-2.5">{t('quests.col.side')}</th>
                  <th className="px-3 py-2.5">{t('quests.col.category')}</th>
                  <th className="px-3 py-2.5">{t('quests.col.type')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((quest) => (
                  <tr
                    key={quest.id}
                    className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                  >
                    <td className="px-3 py-2">
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <QuestLink id={quest.id} nameZh={quest.titleZh} nameEn={quest.titleEn} />
                        <SummaryBadges quest={quest} />
                      </span>
                      <span className="ml-2 font-mono text-xs text-[#7d7a70]">#{quest.id}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#ffd100]">
                      {quest.questLevel > 0 ? quest.questLevel : t('quests.level.dynamic')}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-[#a39f93]">
                      {quest.minLevel > 80 ? '—' : quest.minLevel}
                    </td>
                    <td className="px-3 py-2 text-[#a39f93]">{sideNames[quest.side]}</td>
                    <td className="px-3 py-2 text-xs">
                      {quest.zoneOrSort >= 0 ? (
                        <ZoneLink
                          id={quest.zoneOrSort}
                          nameZh={quest.zoneNameZh || `#${quest.zoneOrSort}`}
                          nameEn={quest.zoneNameEn}
                        />
                      ) : (
                        <span className="text-[#a39f93]">
                          {quest.sortNameZh || `#${-quest.zoneOrSort}`}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-[#a39f93]">{quest.typeNameZh || '—'}</td>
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
