import {
  ZONE_SORT_VALUES,
  ZONE_TYPES,
  getExpansionName,
  getZoneTypeName,
} from '@acore-wowdb/shared';

import { ListPageLayout } from '../../../components/ListPageLayout';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { ExpansionIcon, ZoneTypeIcon } from '../../../components/ZoneIcons';
import { Badge } from '../../../components/ui/Badge';
import { ZoneLink } from '../../../components/ZoneLink';
import { useLocale } from '../../../lib/i18n';
import { useListUrlState } from '../../../lib/list-url-state';
import { parseEnum, parseOptionalInt, parsePage } from '../../../lib/url-params';
import { usePageTitle } from '../../../lib/use-page-title';
import { ZoneFilterBar, type ZoneFilterValues } from '../components/ZoneFilterBar';
import { useZones } from '../hooks';

const PAGE_SIZE = 20;

function formatLevelRange(minLevel: number, maxLevel: number): string {
  if (maxLevel <= 0) return '—';
  return minLevel === maxLevel ? String(maxLevel) : `${minLevel} - ${maxLevel}`;
}

export function ZoneListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('zones.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const filterValues: ZoneFilterValues = {
    q: params.get('q') ?? '',
    typeValue: parseEnum(params.get('type'), ZONE_TYPES, ''),
    mapValue: params.get('mapId') ?? '',
    expansionValue: params.get('expansion') ?? '',
    topOnly: params.get('topOnly') === '1',
    sort: parseEnum(params.get('sort'), ZONE_SORT_VALUES, 'id'),
  };

  const page = parsePage(params.get('page'));

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    type: filterValues.typeValue || undefined,
    mapId: parseOptionalInt(filterValues.mapValue),
    expansion: parseOptionalInt(filterValues.expansionValue),
    topOnly: filterValues.topOnly || undefined,
    sort: filterValues.sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError, refetch } = useZones(queryParams);

  function updateFilters(patch: Partial<ZoneFilterValues>) {
    const merged: ZoneFilterValues = { ...filterValues, ...patch };
    update(
      {
        q: merged.q,
        type: merged.typeValue,
        mapId: merged.mapValue,
        expansion: merged.expansionValue,
        topOnly: merged.topOnly ? '1' : undefined,
        sort: merged.sort,
      },
      { sort: 'id' },
    );
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <ListPageLayout
      title={t('zones.dbTitle')}
      summary={
        data ? tn('zones.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={<ZoneFilterBar values={filterValues} onChange={updateFilters} onReset={reset} />}
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('zones.loading')}
      errorText={t('zones.loadFailed')}
      emptyText={t('zones.empty')}
      onRetry={() => void refetch()}
      onClearFilters={reset}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
    >
      {data && data.items.length > 0 && (
        <DataTable
          columns={[
            { label: t('zones.col.name') },
            { label: t('zones.col.type') },
            { label: t('zones.col.level'), align: 'right' },
            { label: t('zones.col.expansion') },
          ]}
        >
          {data.items.map((zone) => (
            <tr key={zone.id} className={TR_CLASS}>
              <td className={TD_NAME_CLASS}>
                <ZoneLink id={zone.id} nameZh={zone.nameZh} nameEn={zone.nameEn} />
                <span className="ml-2 font-mono text-xs text-ink-muted">#{zone.id}</span>
                {zone.disabled && (
                  <Badge tone="danger" className="ml-2 align-middle">
                    {t('zones.disabledBadge')}
                  </Badge>
                )}
              </td>
              <td className={TD_CLASS}>
                <span className="inline-flex items-center gap-1.5">
                  <ZoneTypeIcon zoneType={zone.zoneType} className="text-gold-dim" />
                  {getZoneTypeName(zone.zoneType, locale)}
                </span>
              </td>
              <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                {formatLevelRange(zone.minLevel, zone.maxLevel)}
              </td>
              <td className={TD_CLASS}>
                <span className="inline-flex items-center gap-1.5">
                  <ExpansionIcon expansion={zone.expansion} />
                  {getExpansionName(zone.expansion, locale) || '—'}
                </span>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </ListPageLayout>
  );
}
