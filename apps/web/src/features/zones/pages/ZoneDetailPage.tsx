import {
  getCreatureRankName,
  getExpansionName,
  getGameObjectTypeName,
  getSideName,
  getZoneTypeName,
  type ZoneDetail,
} from '@acore-wowdb/shared';
import { type ReactNode, useState } from 'react';
import { Link, useParams } from 'react-router';

import { EntityLinks } from '../../../components/EntityLinks';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { ObjectLink } from '../../../components/tooltip/ObjectLink';
import { Pager } from '../../../components/Pager';
import { ZoneLink } from '../../../components/ZoneLink';
import { ApiError } from '../../../lib/api';
import { useEntityName, useLocale } from '../../../lib/i18n';
import { rankColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useZoneCreatures, useZoneDetail, useZoneObjects, useZones } from '../hooks';

const SUB_PAGE_SIZE = 20;
const CHILD_PAGE_SIZE = 50;

type Fact = readonly [label: string, value: ReactNode];

function FactGrid({ facts, title }: { readonly title: string; readonly facts: readonly Fact[] }) {
  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{title}</h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col">
            <dt className="text-xs text-[#7d7a70]">{label}</dt>
            <dd className="text-[#e6e1d3]">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function formatLevelRange(minLevel: number, maxLevel: number): string {
  if (maxLevel <= 0) return '—';
  return minLevel === maxLevel ? String(maxLevel) : `${minLevel} - ${maxLevel}`;
}

/** 副本入口：地图 ID + 可选坐标（WorldMapArea 贴图坐标） */
function formatEntrance(zone: ZoneDetail): string {
  const { entranceMap, entranceX, entranceY } = zone.detail;
  if (entranceMap === null) return '';
  const coords =
    entranceX !== null && entranceY !== null
      ? ` (${entranceX.toFixed(1)}, ${entranceY.toFixed(1)})`
      : '';
  return `#${entranceMap}${coords}`;
}

function ZoneFacts({ zone }: { readonly zone: ZoneDetail }) {
  const { locale, t } = useLocale();
  const { detail } = zone;
  // factionGroupMask：0 争夺 / 2 联盟 / 4 部落 / 6 双方 → SIDE_NAMES 下标 1 / 2 / 3
  const factionControl =
    detail.factionGroupMask === 0
      ? t('zones.detail.contested')
      : getSideName(detail.factionGroupMask / 2, locale);
  const entrance = formatEntrance(zone);

  const facts: readonly Fact[] = [
    [t('zones.detail.fact.id'), `#${zone.id}`],
    [t('zones.detail.fact.type'), getZoneTypeName(zone.zoneType, locale)],
    [t('zones.detail.fact.map'), zone.mapNameZh || `#${zone.mapId}`],
    ...(zone.parentId !== null
      ? ([
          [
            t('zones.detail.fact.parent'),
            <ZoneLink
              key="parent"
              id={zone.parentId}
              nameZh={zone.parentNameZh || `#${zone.parentId}`}
              nameEn={zone.parentNameEn}
            />,
          ],
        ] as const)
      : []),
    [t('zones.detail.fact.levelRange'), formatLevelRange(zone.minLevel, zone.maxLevel)],
    [t('zones.detail.fact.suggestedLevel'), detail.areaLevel >= 0 ? String(detail.areaLevel) : '—'],
    [t('zones.detail.fact.faction'), factionControl],
    ...(entrance !== '' ? ([[t('zones.detail.fact.entrance'), entrance]] as const) : []),
    ...(detail.maxPlayers > 0
      ? ([[t('zones.detail.fact.maxPlayers'), String(detail.maxPlayers)]] as const)
      : []),
    ...(zone.floorCount > 0
      ? ([[t('zones.detail.fact.floors'), String(zone.floorCount)]] as const)
      : []),
    [t('zones.detail.fact.expansion'), getExpansionName(zone.expansion, locale) || '—'],
  ];
  return <FactGrid title={t('zones.detail.basicInfo')} facts={facts} />;
}

export function ZoneDetailPage() {
  const { locale, t, tn } = useLocale();
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;
  const [creaturePage, setCreaturePage] = useState(1);
  const [objectPage, setObjectPage] = useState(1);

  const { data: zone, isPending, isError, error } = useZoneDetail(id);
  const { data: children } = useZones(
    { parent: id, pageSize: CHILD_PAGE_SIZE, sort: 'id' },
    id > 0,
  );
  const { data: creatures, isPending: creaturesPending } = useZoneCreatures(
    id,
    creaturePage,
    SUB_PAGE_SIZE,
  );
  const { data: objects, isPending: objectsPending } = useZoneObjects(
    id,
    objectPage,
    SUB_PAGE_SIZE,
  );
  const name = useEntityName(zone?.nameZh ?? '', zone?.nameEn ?? '');
  usePageTitle(zone ? t('zones.detail.pageTitle', { name: name.primary }) : t('zones.title'));

  if (id <= 0) {
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">{t('zones.detail.invalidId')}</p>
        <Link to="/zones" className="text-sm text-[#ffd100] hover:underline">
          {t('zones.detail.back')}
        </Link>
      </section>
    );
  }

  if (isPending) {
    return <p className="py-6 text-sm text-[#a39f93]">{t('zones.detail.loading')}</p>;
  }

  if (isError || !zone) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">
          {isNotFound ? t('zones.detail.notFound', { id }) : t('zones.detail.loadFailed')}
        </p>
        <Link to="/zones" className="text-sm text-[#ffd100] hover:underline">
          {t('zones.detail.back')}
        </Link>
      </section>
    );
  }

  const creatureTotalPages = creatures
    ? Math.max(1, Math.ceil(creatures.total / creatures.pageSize))
    : 1;
  const objectTotalPages = objects ? Math.max(1, Math.ceil(objects.total / objects.pageSize)) : 1;

  return (
    <section className="space-y-6">
      <div className="text-xs text-[#a39f93]">
        <Link to="/zones" className="hover:text-[#ffd100]">
          {t('zones.dbTitle')}
        </Link>
        <span className="mx-2">/</span>
        <span>#{zone.id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-2xl font-bold leading-tight text-[#ffffff]">{name.primary}</h1>
          {name.secondary !== '' && <p className="text-sm text-[#a39f93]">{name.secondary}</p>}
          <p className="text-xs text-[#7d7a70]">
            {getZoneTypeName(zone.zoneType, locale)}
            <span className="mx-2">·</span>
            {zone.mapNameZh || `#${zone.mapId}`}
            <span className="mx-2">·</span>
            <Link to={`/quests?zoneId=${zone.id}`} className="text-[#ffd100] hover:underline">
              {t('zones.detail.questsLink')}
            </Link>
          </p>
        </div>
        <EntityLinks
          type="zone"
          id={zone.id}
          nameZh={zone.nameZh}
          nameEn={zone.nameEn}
          className="ml-auto self-start"
        />
      </header>

      <ZoneFacts zone={zone} />

      {zone.childCount > 0 && (
        <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-[#ffd100]">{t('zones.detail.children')}</h2>
            <span className="text-xs text-[#a39f93]">
              {tn('zones.detail.childrenTotal', zone.childCount)}
            </span>
          </div>
          {children ? (
            children.items.length > 0 ? (
              <ul className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {children.items.map((child) => (
                  <li key={child.id} className="flex items-center gap-2">
                    <ZoneLink id={child.id} nameZh={child.nameZh} nameEn={child.nameEn} />
                    <span className="ml-auto shrink-0 font-mono text-xs text-[#a39f93]">
                      {formatLevelRange(child.minLevel, child.maxLevel)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#7d7a70]">—</p>
            )
          ) : (
            <p className="text-sm text-[#a39f93]">{t('common.loading')}</p>
          )}
        </div>
      )}

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">{t('zones.detail.creatures')}</h2>
          {creatures && (
            <span className="text-xs text-[#a39f93]">
              {tn('zones.detail.creaturesTotal', creatures.total)}
            </span>
          )}
        </div>
        {creaturesPending && (
          <p className="text-sm text-[#a39f93]">{t('zones.detail.creaturesLoading')}</p>
        )}
        {creatures && creatures.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">{t('zones.detail.creaturesEmpty')}</p>
        )}
        {creatures && creatures.items.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                    <th className="py-2 pr-3">{t('npcs.col.name')}</th>
                    <th className="py-2 pr-3 text-right">{t('npcs.col.level')}</th>
                    <th className="py-2 pr-3">{t('npcs.col.rank')}</th>
                    <th className="py-2 text-right">{t('common.col.spawns')}</th>
                  </tr>
                </thead>
                <tbody>
                  {creatures.items.map((creature) => (
                    <tr
                      key={creature.id}
                      className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                    >
                      <td className="py-2 pr-3">
                        <NpcLink
                          id={creature.id}
                          nameZh={creature.nameZh}
                          nameEn={creature.nameEn}
                          rankType={creature.rankType}
                        />
                        {creature.subNameZh && (
                          <span className="ml-2 text-xs text-[#ffd100]">
                            &lt;{creature.subNameZh}&gt;
                          </span>
                        )}
                        {creature.isBoss && (
                          <span className="ml-2 rounded border border-[#664d1f] bg-[#2a2110] px-1.5 py-0.5 text-[11px] text-[#ffd100]">
                            {t('common.boss')}
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                        {formatLevelRange(creature.minLevel, creature.maxLevel)}
                      </td>
                      <td
                        className="py-2 pr-3 text-xs"
                        style={{ color: rankColor(creature.rankType) }}
                      >
                        {creature.rankType > 0
                          ? getCreatureRankName(creature.rankType, locale)
                          : '—'}
                      </td>
                      <td className="py-2 text-right font-mono text-[#a39f93]">
                        {creature.spawnCount.toLocaleString(locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {creatures.total > SUB_PAGE_SIZE && (
              <Pager
                page={creatures.page}
                totalPages={creatureTotalPages}
                onChange={setCreaturePage}
              />
            )}
          </>
        )}
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">{t('zones.detail.objects')}</h2>
          {objects && (
            <span className="text-xs text-[#a39f93]">
              {tn('zones.detail.objectsTotal', objects.total)}
            </span>
          )}
        </div>
        {objectsPending && (
          <p className="text-sm text-[#a39f93]">{t('zones.detail.objectsLoading')}</p>
        )}
        {objects && objects.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">{t('zones.detail.objectsEmpty')}</p>
        )}
        {objects && objects.items.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                    <th className="py-2 pr-3">{t('objects.col.name')}</th>
                    <th className="py-2 pr-3">{t('objects.col.type')}</th>
                    <th className="py-2 text-right">{t('common.col.spawns')}</th>
                  </tr>
                </thead>
                <tbody>
                  {objects.items.map((object) => (
                    <tr
                      key={object.id}
                      className="border-b border-[#1b1e23] last:border-b-0 hover:bg-[#181c23]"
                    >
                      <td className="py-2 pr-3">
                        <ObjectLink id={object.id} nameZh={object.nameZh} nameEn={object.nameEn} />
                      </td>
                      <td className="py-2 pr-3 text-[#a39f93]">
                        {getGameObjectTypeName(object.objectType, locale) ||
                          `#${object.objectType}`}
                      </td>
                      <td className="py-2 text-right font-mono text-[#a39f93]">
                        {object.spawnCount.toLocaleString(locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {objects.total > SUB_PAGE_SIZE && (
              <Pager page={objects.page} totalPages={objectTotalPages} onChange={setObjectPage} />
            )}
          </>
        )}
      </div>
    </section>
  );
}
