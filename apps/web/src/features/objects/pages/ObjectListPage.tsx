import { getGameObjectTypeName, OBJECT_SORT_VALUES, PAGINATION } from '@acore-wowdb/shared';

import { ListPageLayout } from '../../../components/ListPageLayout';
import { ObjectLink } from '../../../components/tooltip/ObjectLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { ZoneLink } from '../../../components/ZoneLink';
import { useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { useListUrlState } from '../../../lib/list-url-state';
import { parseEnum, parseOptionalInt, parsePage } from '../../../lib/url-params';
import { usePageTitle } from '../../../lib/use-page-title';
import { ObjectFilterBar, type ObjectFilterValues } from '../components/ObjectFilterBar';
import { useObjects } from '../hooks';

export function ObjectListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('objects.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const filterValues: ObjectFilterValues = {
    q: params.get('q') ?? '',
    typeValue: params.get('type') ?? '',
    reqSkillValue: params.get('reqSkillId') ?? '',
    sort: parseEnum(params.get('sort'), OBJECT_SORT_VALUES, 'id'),
  };

  const page = parsePage(params.get('page'));

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    type: parseOptionalInt(filterValues.typeValue),
    reqSkillId: parseOptionalInt(filterValues.reqSkillValue),
    sort: filterValues.sort,
    page,
    pageSize: PAGINATION.defaultPageSize,
  };

  const { data, isPending, isError, refetch } = useObjects(queryParams);

  function updateFilters(patch: Partial<ObjectFilterValues>) {
    const merged: ObjectFilterValues = { ...filterValues, ...patch };
    update(
      {
        q: merged.q,
        type: merged.typeValue,
        reqSkillId: merged.reqSkillValue,
        sort: merged.sort,
      },
      { sort: 'id' },
    );
  }

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;

  return (
    <ListPageLayout
      title={t('objects.dbTitle')}
      summary={
        data ? tn('objects.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={<ObjectFilterBar values={filterValues} onChange={updateFilters} onReset={reset} />}
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('objects.loading')}
      errorText={t('objects.loadFailed')}
      emptyText={t('objects.empty')}
      onRetry={() => void refetch()}
      onClearFilters={reset}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
    >
      {data && data.items.length > 0 && (
        <DataTable
          columns={[
            { label: t('objects.col.name') },
            { label: t('objects.col.type') },
            { label: t('objects.col.skill') },
            { label: t('objects.col.zone') },
          ]}
        >
          {data.items.map((object) => (
            <tr key={object.id} className={TR_CLASS}>
              <td className={TD_NAME_CLASS}>
                <ObjectLink id={object.id} nameZh={object.nameZh} nameEn={object.nameEn} />
                <span className="ml-2 font-mono text-xs text-ink-muted">#{object.id}</span>
              </td>
              <td className={TD_CLASS}>
                {getGameObjectTypeName(object.objectType, locale) || `#${object.objectType}`}
              </td>
              <td className={`${TD_CLASS} font-mono`}>
                {object.reqSkillId > 0 ? `#${object.reqSkillId} (${object.reqSkillValue})` : '—'}
              </td>
              <td className={`${TD_CLASS} font-mono`}>
                {object.zoneId !== null ? (
                  <ZoneLink id={object.zoneId} nameZh={`#${object.zoneId}`} />
                ) : (
                  <span className="text-ink-muted">—</span>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </ListPageLayout>
  );
}
