import {
  ACHIEVEMENT_SORT_VALUES,
  getSideName,
  PAGINATION,
  type AchievementSort,
} from '@acore-wowdb/shared';

import { DictLink } from '../../../components/DictLink';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { usePageTitle } from '../../../lib/use-page-title';
import { AchievementCategorySidebar, CategoryRef } from '../components/CategorySidebar';
import { Dash } from '../components/DictDetailFrame';
import { DictFilterBar } from '../components/DictFilterBar';
import { DictListLayout, DictTable, TD_CLASS, TR_CLASS } from '../components/DictListLayout';
import { useAchievementCategories, useAchievements } from '../hooks';
import { useListUrlState } from '../../../lib/list-url-state';
import { parseBoundedInt, parseEnum, parsePage } from '../../../lib/url-params';

const SORT_OPTIONS: readonly { value: AchievementSort; labelKey: MessageKey }[] = [
  { value: 'id', labelKey: 'dicts.sort.idAsc' },
  { value: '-id', labelKey: 'dicts.sort.idDesc' },
  { value: 'points', labelKey: 'dicts.sort.pointsAsc' },
  { value: '-points', labelKey: 'dicts.sort.pointsDesc' },
  { value: 'name', labelKey: 'dicts.sort.nameAsc' },
  { value: '-name', labelKey: 'dicts.sort.nameDesc' },
];

/** Achievement.dbc Faction：1 联盟 / 2 部落 / 3 双方 */
const SIDE_VALUES = [1, 2, 3] as const;

export function AchievementListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('dicts.achievements.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const q = params.get('q') ?? '';
  const categoryValue = params.get('category') ?? '';
  const sideValue = params.get('side') ?? '';
  const sort = parseEnum(params.get('sort'), ACHIEVEMENT_SORT_VALUES, 'id' as AchievementSort);
  const page = parsePage(params.get('page'));

  const categoryId = parseBoundedInt(categoryValue, 1, 65535);
  const side = parseBoundedInt(sideValue, 1, 3);

  const { data: categories } = useAchievementCategories();
  const { data, isPending, isError } = useAchievements({
    q: q.trim() || undefined,
    category: categoryId,
    side,
    sort,
    page,
    pageSize: PAGINATION.defaultPageSize,
  });

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;
  const changeFilter = (patch: Record<string, string | undefined>) =>
    update({ q, category: categoryValue, side: sideValue, sort, ...patch }, { sort: 'id' });

  return (
    <DictListLayout
      title={t('dicts.achievements.dbTitle')}
      summary={
        data
          ? tn('dicts.achievements.summary', data.total, { page: data.page, pages: totalPages })
          : undefined
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data ? data.items.length === 0 : false}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
      sidebar={
        categories && (
          <AchievementCategorySidebar
            title={t('dicts.achievements.categories')}
            categories={categories.categories}
            activeId={categoryId ?? null}
            onSelect={(nextId) => changeFilter({ category: nextId === null ? '' : String(nextId) })}
          />
        )
      }
      filter={
        <DictFilterBar
          q={q}
          onQChange={(value) => changeFilter({ q: value })}
          onReset={reset}
          selects={[
            {
              label: t('dicts.filter.side'),
              value: sideValue,
              onChange: (value) => changeFilter({ side: value }),
              options: [
                { value: '', label: t('dicts.filter.sideAny') },
                ...SIDE_VALUES.map((value) => ({
                  value: String(value),
                  label: getSideName(value, locale),
                })),
              ],
            },
            {
              label: t('dicts.filter.sort'),
              value: sort,
              onChange: (value) => changeFilter({ sort: value }),
              options: SORT_OPTIONS.map((opt) => ({ value: opt.value, label: t(opt.labelKey) })),
            },
          ]}
        />
      }
    >
      <DictTable
        columns={[
          t('dicts.achievements.col.name'),
          t('dicts.achievements.col.category'),
          t('dicts.achievements.col.points'),
          t('dicts.achievements.col.side'),
          t('dicts.achievements.col.reward'),
        ]}
      >
        {data?.items.map((achievement) => (
          <tr key={achievement.id} className={TR_CLASS}>
            <td className={`${TD_CLASS} text-ink`}>
              <DictLink
                type="achievement"
                id={achievement.id}
                nameZh={achievement.nameZh}
                nameEn={achievement.nameEn}
                icon={achievement.icon}
                showIcon
              />
              <span className="ml-2 font-mono text-ink-muted">#{achievement.id}</span>
            </td>
            <td className={TD_CLASS}>
              <CategoryRef
                listPath="/achievements"
                categoryId={achievement.categoryId}
                nameZh={achievement.categoryNameZh}
                nameEn={achievement.categoryNameEn}
              />
            </td>
            <td className={TD_CLASS}>{achievement.points}</td>
            <td className={TD_CLASS}>{getSideName(achievement.side, locale) || <Dash />}</td>
            <td className={`${TD_CLASS} max-w-xs truncate`}>
              {achievement.rewardZh !== '' ? achievement.rewardZh : <Dash />}
            </td>
          </tr>
        ))}
      </DictTable>
    </DictListLayout>
  );
}
