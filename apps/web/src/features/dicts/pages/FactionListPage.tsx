import {
  FACTION_SORT_VALUES,
  getSideName,
  PAGINATION,
  type FactionSort,
} from '@acore-wowdb/shared';

import { DictLink } from '../../../components/DictLink';
import { SideLabel } from '../../../components/SideIcon';
import { type MessageKey, pickText, useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { FACTION_PARENTS } from '../../../lib/nav-data';
import { usePageTitle } from '../../../lib/use-page-title';
import { DictFilterBar } from '../components/DictFilterBar';
import { DictListLayout, DictTable, TD_CLASS, TR_CLASS } from '../components/DictListLayout';
import { useFactions } from '../hooks';
import { useListUrlState } from '../../../lib/list-url-state';
import { parseBoundedInt, parseEnum, parsePage } from '../../../lib/url-params';

const SORT_OPTIONS: readonly { value: FactionSort; labelKey: MessageKey }[] = [
  { value: 'id', labelKey: 'dicts.sort.idAsc' },
  { value: '-id', labelKey: 'dicts.sort.idDesc' },
  { value: 'name', labelKey: 'dicts.sort.nameAsc' },
  { value: '-name', labelKey: 'dicts.sort.nameDesc' },
];

const SIDE_VALUES = [0, 1, 2, 3] as const;

export function FactionListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('dicts.factions.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const q = params.get('q') ?? '';
  const sideValue = params.get('side') ?? '';
  const parentFactionIdValue = params.get('parentFactionId') ?? '';
  const sort = parseEnum(params.get('sort'), FACTION_SORT_VALUES, 'id' as FactionSort);
  const page = parsePage(params.get('page'));
  const side = parseBoundedInt(sideValue, 0, 3);
  const parentFactionId = parseBoundedInt(parentFactionIdValue, 1, 32767);

  const { data, isPending, isError } = useFactions({
    q: q.trim() || undefined,
    side,
    parentFactionId,
    sort,
    page,
    pageSize: PAGINATION.defaultPageSize,
  });

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;
  const changeFilter = (patch: Record<string, string | undefined>) =>
    update(
      { q, side: sideValue, parentFactionId: parentFactionIdValue, sort, ...patch },
      { sort: 'id' },
    );

  return (
    <DictListLayout
      title={t('dicts.factions.dbTitle')}
      summary={
        data
          ? tn('dicts.factions.summary', data.total, { page: data.page, pages: totalPages })
          : undefined
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data ? data.items.length === 0 : false}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
      filter={
        <DictFilterBar
          q={q}
          onQChange={(value) => changeFilter({ q: value })}
          onReset={reset}
          selects={[
            {
              label: t('dicts.factions.filter.parent'),
              value: parentFactionIdValue,
              onChange: (value) => changeFilter({ parentFactionId: value }),
              options: [
                { value: '', label: t('dicts.factions.filter.parentAny') },
                ...FACTION_PARENTS.map((parent) => ({
                  value: String(parent.id),
                  label: pickText(parent.label, locale),
                })),
              ],
            },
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
          t('dicts.factions.col.name'),
          t('dicts.factions.col.parent'),
          t('dicts.factions.col.side'),
          t('dicts.factions.col.rep'),
        ]}
      >
        {data?.items.map((faction) => (
          <tr key={faction.id} className={TR_CLASS}>
            <td className={`${TD_CLASS} text-ink`}>
              <DictLink
                type="faction"
                id={faction.id}
                nameZh={faction.nameZh}
                nameEn={faction.nameEn}
              />
              <span className="ml-2 font-mono text-ink-muted">#{faction.id}</span>
            </td>
            <td className={TD_CLASS}>
              {faction.parentFactionId !== null ? (
                <DictLink
                  type="faction"
                  id={faction.parentFactionId}
                  nameZh={faction.parentNameZh || `#${faction.parentFactionId}`}
                  nameEn={faction.parentNameEn}
                />
              ) : (
                <span className="text-ink-muted">—</span>
              )}
            </td>
            <td className={TD_CLASS}>
              <SideLabel side={faction.side} />
            </td>
            <td className={TD_CLASS}>
              {faction.categoryId !== null ? t('dicts.factions.hasRep') : t('dicts.factions.noRep')}
            </td>
          </tr>
        ))}
      </DictTable>
    </DictListLayout>
  );
}
