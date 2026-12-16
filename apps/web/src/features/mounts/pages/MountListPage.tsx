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

import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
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

  const { data, isPending, isError } = useMounts(queryParams);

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
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold text-[#ffd100]">{t('mounts.dbTitle')}</h1>
        {data && (
          <span className="text-xs text-[#a39f93]">
            {tn('mounts.summary', data.total, { page: data.page, pages: totalPages })}
          </span>
        )}
      </div>

      <MountFilterBar values={filterValues} onChange={updateFilters} onReset={resetFilters} />

      {isPending && <p className="py-6 text-sm text-[#a39f93]">{t('mounts.loading')}</p>}

      {isError && (
        <p className="rounded border border-[#5a2424] bg-[#241212] p-3 text-sm text-[#ff8a8a]">
          {t('mounts.loadFailed')}
        </p>
      )}

      {data && data.items.length === 0 && (
        <p className="rounded border border-[#2a2d33] bg-[#12151a] p-6 text-center text-sm text-[#a39f93]">
          {t('mounts.empty')}
        </p>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="overflow-x-auto rounded border border-[#2a2d33] bg-[#12151a]">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2a2d33] bg-[#161920] text-left text-xs text-[#a39f93]">
                  <th className="px-3 py-2.5">{t('mounts.col.name')}</th>
                  <th className="px-3 py-2.5">{t('mounts.col.type')}</th>
                  <th className="px-3 py-2.5">{t('mounts.col.side')}</th>
                  <th className="px-3 py-2.5">{t('mounts.col.speed')}</th>
                  <th className="px-3 py-2.5">{t('mounts.col.item')}</th>
                  <th className="px-3 py-2.5">{t('mounts.col.creature')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((mount) => {
                  const speeds: string[] = [];
                  if (mount.speedGround > 0) {
                    speeds.push(t('mounts.speed.ground', { pct: mount.speedGround }));
                  }
                  if (mount.speedFlying > 0) {
                    speeds.push(t('mounts.speed.flying', { pct: mount.speedFlying }));
                  }
                  return (
                    <tr
                      key={mount.spellId}
                      className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                    >
                      <td className="px-3 py-2">
                        <SpellLink
                          id={mount.spellId}
                          nameZh={mount.nameZh}
                          nameEn={mount.nameEn}
                          icon={mount.icon}
                          showIcon
                        />
                        <span className="ml-2 font-mono text-xs text-[#7d7a70]">
                          #{mount.spellId}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-xs text-[#a39f93]">
                        {getMountTypeName(mount.mountType, locale)}
                      </td>
                      <td className="px-3 py-2 text-xs text-[#a39f93]">
                        {t(SIDE_LABEL_KEYS[mount.side])}
                      </td>
                      <td className="px-3 py-2 text-xs text-[#a39f93]">
                        {speeds.length > 0 ? speeds.join(' · ') : '—'}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {mount.itemId !== null ? (
                          <ItemLink
                            id={mount.itemId}
                            nameZh={mount.itemNameZh || `#${mount.itemId}`}
                            nameEn={mount.itemNameEn}
                            quality={mount.itemQuality}
                            showIcon
                          />
                        ) : (
                          <span className="text-[#7d7a70]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {mount.creatureId !== null ? (
                          <NpcLink
                            id={mount.creatureId}
                            nameZh={mount.creatureNameZh || `#${mount.creatureId}`}
                          />
                        ) : (
                          <span className="text-[#7d7a70]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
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
