import {
  getMountTypeName,
  ITEM_SIDES,
  MOUNT_SORT_VALUES,
  MOUNT_TYPES,
  PAGINATION,
  type ItemSide,
} from '@acore-wowdb/shared';

import { ListPageLayout } from '../../../components/ListPageLayout';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { totalPages as calcTotalPages } from '../../../lib/pagination';
import { useListUrlState } from '../../../lib/list-url-state';
import { parseEnum, parseOptionalEnum, parsePage } from '../../../lib/url-params';
import { usePageTitle } from '../../../lib/use-page-title';
import { MountFilterBar, type MountFilterValues } from '../components/MountFilterBar';
import { useMounts } from '../hooks';

const SIDE_LABEL_KEYS: Readonly<Record<ItemSide, MessageKey>> = {
  alliance: 'mounts.side.alliance',
  horde: 'mounts.side.horde',
  both: 'mounts.side.both',
};

export function MountListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('mounts.title'));
  const { params, update, reset, setPage } = useListUrlState();

  const filterValues: MountFilterValues = {
    q: params.get('q') ?? '',
    typeValue: params.get('type') ?? '',
    sideValue: params.get('side') ?? '',
    sort: parseEnum(params.get('sort'), MOUNT_SORT_VALUES, 'id'),
  };

  const page = parsePage(params.get('page'));

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    mountType: parseOptionalEnum(filterValues.typeValue, MOUNT_TYPES) ?? undefined,
    side: parseOptionalEnum(filterValues.sideValue, ITEM_SIDES) ?? undefined,
    sort: filterValues.sort,
    page,
    pageSize: PAGINATION.defaultPageSize,
  };

  const { data, isPending, isError, refetch } = useMounts(queryParams);

  function updateFilters(patch: Partial<MountFilterValues>) {
    const merged: MountFilterValues = { ...filterValues, ...patch };
    update(
      {
        q: merged.q,
        type: merged.typeValue,
        side: merged.sideValue,
        sort: merged.sort,
      },
      { sort: 'id' },
    );
  }

  const totalPages = data ? calcTotalPages(data.total, data.pageSize) : 1;

  return (
    <ListPageLayout
      title={t('mounts.dbTitle')}
      summary={
        data ? tn('mounts.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={<MountFilterBar values={filterValues} onChange={updateFilters} onReset={reset} />}
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('mounts.loading')}
      errorText={t('mounts.loadFailed')}
      emptyText={t('mounts.empty')}
      onRetry={() => void refetch()}
      onClearFilters={reset}
      page={page}
      totalPages={totalPages}
      onPageChange={setPage}
    >
      {data && data.items.length > 0 && (
        <DataTable
          columns={[
            { label: t('mounts.col.name') },
            { label: t('mounts.col.type') },
            { label: t('mounts.col.side') },
            { label: t('mounts.col.speed') },
            { label: t('mounts.col.item') },
            { label: t('mounts.col.creature') },
          ]}
        >
          {data.items.map((mount) => {
            const speeds: string[] = [];
            if (mount.speedGround > 0) {
              speeds.push(t('mounts.speed.ground', { pct: mount.speedGround }));
            }
            if (mount.speedFlying > 0) {
              speeds.push(t('mounts.speed.flying', { pct: mount.speedFlying }));
            }
            return (
              <tr key={mount.spellId} className={TR_CLASS}>
                <td className={TD_NAME_CLASS}>
                  <SpellLink
                    id={mount.spellId}
                    nameZh={mount.nameZh}
                    nameEn={mount.nameEn}
                    icon={mount.icon}
                    showIcon
                  />
                  <span className="ml-2 font-mono text-xs text-ink-muted">#{mount.spellId}</span>
                </td>
                <td className={TD_CLASS}>{getMountTypeName(mount.mountType, locale)}</td>
                <td className={TD_CLASS}>{t(SIDE_LABEL_KEYS[mount.side])}</td>
                <td className={TD_CLASS}>{speeds.length > 0 ? speeds.join(' · ') : '—'}</td>
                <td className={TD_CLASS}>
                  {mount.itemId !== null ? (
                    <ItemLink
                      id={mount.itemId}
                      nameZh={mount.itemNameZh || `#${mount.itemId}`}
                      nameEn={mount.itemNameEn}
                      quality={mount.itemQuality}
                      showIcon
                    />
                  ) : (
                    <span className="text-ink-muted">—</span>
                  )}
                </td>
                <td className={TD_CLASS}>
                  {mount.creatureId !== null ? (
                    <NpcLink
                      id={mount.creatureId}
                      nameZh={mount.creatureNameZh || `#${mount.creatureId}`}
                    />
                  ) : (
                    <span className="text-ink-muted">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </DataTable>
      )}
    </ListPageLayout>
  );
}
