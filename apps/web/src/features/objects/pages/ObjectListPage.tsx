import { OBJECT_SORT_VALUES, getGameObjectTypeName, type ObjectSort } from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { ListPageLayout } from '../../../components/ListPageLayout';
import { ObjectLink } from '../../../components/tooltip/ObjectLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { ZoneLink } from '../../../components/ZoneLink';
import { useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { ObjectFilterBar, type ObjectFilterValues } from '../components/ObjectFilterBar';
import { useObjects } from '../hooks';

const PAGE_SIZE = 20;

function parseOptionalInt(raw: string | null): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

function parseSort(raw: string | null): ObjectSort {
  if (raw && (OBJECT_SORT_VALUES as readonly string[]).includes(raw)) {
    return raw as ObjectSort;
  }
  return 'id';
}

export function ObjectListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('objects.title'));
  const [params, setParams] = useSearchParams();

  const filterValues: ObjectFilterValues = {
    q: params.get('q') ?? '',
    typeValue: params.get('type') ?? '',
    reqSkillValue: params.get('reqSkillId') ?? '',
    sort: parseSort(params.get('sort')),
  };

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    type: parseOptionalInt(filterValues.typeValue),
    reqSkillId: parseOptionalInt(filterValues.reqSkillValue),
    sort: filterValues.sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError, refetch } = useObjects(queryParams);

  function updateFilters(patch: Partial<ObjectFilterValues>) {
    const merged: ObjectFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.typeValue) next.set('type', merged.typeValue);
    if (merged.reqSkillValue) next.set('reqSkillId', merged.reqSkillValue);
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
    <ListPageLayout
      title={t('objects.dbTitle')}
      summary={
        data ? tn('objects.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={
        <ObjectFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('objects.loading')}
      errorText={t('objects.loadFailed')}
      emptyText={t('objects.empty')}
      onRetry={() => void refetch()}
      onClearFilters={resetFilters}
      page={page}
      totalPages={totalPages}
      onPageChange={goToPage}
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
