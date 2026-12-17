import {
  getMountTypeName,
  ITEM_SIDES,
  MOUNT_SORT_VALUES,
  MOUNT_TYPES,
  type ItemSide,
  type MountSort,
  type MountType,
} from '@acore-wowdb/shared';
import { useSearchParams } from 'react-router';

import { ListPageLayout } from '../../../components/ListPageLayout';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { type MessageKey, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { MountFilterBar, type MountFilterValues } from '../components/MountFilterBar';
import { useMounts } from '../hooks';

const PAGE_SIZE = 20;

const SIDE_LABEL_KEYS: Readonly<Record<ItemSide, MessageKey>> = {
  alliance: 'mounts.side.alliance',
  horde: 'mounts.side.horde',
  both: 'mounts.side.both',
};

function parseOptionalInt(raw: string | null | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  return Number(raw);
}

function parseMountType(raw: string | null): MountType | undefined {
  if (raw && (MOUNT_TYPES as readonly string[]).includes(raw)) {
    return raw as MountType;
  }
  return undefined;
}

function parseSide(raw: string | null): ItemSide | undefined {
  if (raw && (ITEM_SIDES as readonly string[]).includes(raw)) {
    return raw as ItemSide;
  }
  return undefined;
}

function parseSort(raw: string | null): MountSort {
  if (raw && (MOUNT_SORT_VALUES as readonly string[]).includes(raw)) {
    return raw as MountSort;
  }
  return 'id';
}

export function MountListPage() {
  const { locale, t, tn } = useLocale();
  usePageTitle(t('mounts.title'));
  const [params, setParams] = useSearchParams();

  const filterValues: MountFilterValues = {
    q: params.get('q') ?? '',
    typeValue: params.get('type') ?? '',
    sideValue: params.get('side') ?? '',
    sort: parseSort(params.get('sort')),
  };

  const page = Math.max(1, parseOptionalInt(params.get('page')) ?? 1);

  const queryParams = {
    q: filterValues.q.trim() || undefined,
    mountType: parseMountType(filterValues.typeValue || null),
    side: parseSide(filterValues.sideValue || null),
    sort: filterValues.sort,
    page,
    pageSize: PAGE_SIZE,
  };

  const { data, isPending, isError, refetch } = useMounts(queryParams);

  function updateFilters(patch: Partial<MountFilterValues>) {
    const merged: MountFilterValues = { ...filterValues, ...patch };
    const next = new URLSearchParams();
    if (merged.q) next.set('q', merged.q);
    if (merged.typeValue) next.set('type', merged.typeValue);
    if (merged.sideValue) next.set('side', merged.sideValue);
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
      title={t('mounts.dbTitle')}
      summary={
        data ? tn('mounts.summary', data.total, { page: data.page, pages: totalPages }) : undefined
      }
      filter={
        <MountFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />
      }
      isPending={isPending}
      isError={isError}
      isEmpty={data !== undefined && data.items.length === 0}
      loadingText={t('mounts.loading')}
      errorText={t('mounts.loadFailed')}
      emptyText={t('mounts.empty')}
      onRetry={() => void refetch()}
      onClearFilters={resetFilters}
      page={page}
      totalPages={totalPages}
      onPageChange={goToPage}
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
