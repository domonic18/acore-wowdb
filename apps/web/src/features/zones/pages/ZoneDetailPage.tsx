import {
  getCreatureRankName,
  getExpansionName,
  getGameObjectTypeName,
  getSideName,
  getZoneTypeName,
  type ZoneDetail,
} from '@acore-wowdb/shared';
import { MapPin } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useParams } from 'react-router';

import { EntityLinks } from '../../../components/EntityLinks';
import { Pager } from '../../../components/Pager';
import { BossBadge, NpcRankIcon } from '../../../components/NpcRankIcon';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { ObjectLink } from '../../../components/tooltip/ObjectLink';
import { ExpansionIcon, ZoneTypeIcon } from '../../../components/ZoneIcons';
import { ZoneLink } from '../../../components/ZoneLink';
import { ZoneMap } from '../../../components/ZoneMap';
import { ZoneDisabledBanner } from '../components/ZoneDisabledBanner';
import { DetailLoading, DetailStatus } from '../../../components/ui/DetailStatus';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Section } from '../../../components/ui/Section';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { ApiError } from '../../../lib/api';
import { useEntityName, useLocale } from '../../../lib/i18n';
import { rankColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useZoneCreatures, useZoneDetail, useZoneObjects, useZones } from '../hooks';

const SUB_PAGE_SIZE = 20;
const CHILD_PAGE_SIZE = 50;

type Fact = readonly [label: string, value: ReactNode];

function formatLevelRange(minLevel: number, maxLevel: number): string {
  if (maxLevel <= 0) return '—';
  return minLevel === maxLevel ? String(maxLevel) : `${minLevel} - ${maxLevel}`;
}

/** 副本入口只保留所在区域地图编号，入口坐标改由地图呈现 */
function formatEntrance(zone: ZoneDetail): string {
  const { entranceMap } = zone.detail;
  return entranceMap === null ? '' : `#${entranceMap}`;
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
    [
      t('zones.detail.fact.type'),
      <span className="inline-flex items-center gap-1.5">
        <ZoneTypeIcon zoneType={zone.zoneType} className="text-gold-dim" />
        {getZoneTypeName(zone.zoneType, locale)}
      </span>,
    ],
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
    [
      t('zones.detail.fact.expansion'),
      <span className="inline-flex items-center gap-1.5">
        <ExpansionIcon expansion={zone.expansion} />
        {getExpansionName(zone.expansion, locale) || '—'}
      </span>,
    ],
  ];

  return (
    <Section title={t('zones.detail.basicInfo')}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="text-ink">{value}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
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
      <DetailStatus
        variant="invalid"
        id={id}
        listTo="/zones"
        backLabelKey="zones.detail.back"
        invalidKey="zones.detail.invalidId"
        notFoundKey="zones.detail.notFound"
        loadFailedKey="zones.detail.loadFailed"
      />
    );
  }

  if (isPending) {
    return <DetailLoading loadingKey="zones.detail.loading" />;
  }

  if (isError || !zone) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <DetailStatus
        variant={isNotFound ? 'notFound' : 'error'}
        id={id}
        listTo="/zones"
        backLabelKey="zones.detail.back"
        invalidKey="zones.detail.invalidId"
        notFoundKey="zones.detail.notFound"
        loadFailedKey="zones.detail.loadFailed"
      />
    );
  }

  const creatureTotalPages = creatures
    ? Math.max(1, Math.ceil(creatures.total / creatures.pageSize))
    : 1;
  const objectTotalPages = objects ? Math.max(1, Math.ceil(objects.total / objects.pageSize)) : 1;

  return (
    <section className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: t('zones.dbTitle'), to: '/zones' }, { label: `#${zone.id}` }]}
        icon={<ExpansionIcon expansion={zone.expansion} size="lg" />}
        title={name.primary}
        subtitle={name.secondary}
        meta={
          <p className="inline-flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <ZoneTypeIcon zoneType={zone.zoneType} />
              {getZoneTypeName(zone.zoneType, locale)}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {zone.mapNameZh || `#${zone.mapId}`}
            </span>
            <Link
              to={`/quests?zoneId=${zone.id}`}
              className="text-gold transition-colors hover:text-gold-bright"
            >
              {t('zones.detail.questsLink')}
            </Link>
          </p>
        }
        actions={<EntityLinks type="zone" id={zone.id} nameZh={zone.nameZh} nameEn={zone.nameEn} />}
      />

      {zone.disabled && zone.detail.disabled !== null && (
        <ZoneDisabledBanner zoneType={zone.zoneType} disabled={zone.detail.disabled} />
      )}

      <ZoneFacts zone={zone} />

      <Section title={t('map.title')}>
        <ZoneMap zoneId={zone.id} floorCount={zone.floorCount} />
      </Section>

      {zone.childCount > 0 && (
        <Section
          title={t('zones.detail.children')}
          count={tn('zones.detail.childrenTotal', zone.childCount)}
        >
          {children ? (
            children.items.length > 0 ? (
              <ul className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {children.items.map((child) => (
                  <li
                    key={child.id}
                    className="flex items-center gap-2 rounded-md border border-edge-subtle bg-canvas px-3 py-2 transition-colors duration-150 hover:border-gold-dim"
                  >
                    <ZoneLink id={child.id} nameZh={child.nameZh} nameEn={child.nameEn} />
                    <span className="ml-auto shrink-0 font-mono text-xs text-ink-soft">
                      {formatLevelRange(child.minLevel, child.maxLevel)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-muted">—</p>
            )
          ) : (
            <p className="text-sm text-ink-soft">{t('common.loading')}</p>
          )}
        </Section>
      )}

      <Section
        title={t('zones.detail.creatures')}
        count={creatures ? tn('zones.detail.creaturesTotal', creatures.total) : undefined}
      >
        {creaturesPending && (
          <p className="text-sm text-ink-soft">{t('zones.detail.creaturesLoading')}</p>
        )}
        {creatures && creatures.items.length === 0 && (
          <p className="text-sm text-ink-muted">{t('zones.detail.creaturesEmpty')}</p>
        )}
        {creatures && creatures.items.length > 0 && (
          <>
            <DataTable
              wrapperClassName="rounded-md shadow-none"
              columns={[
                { label: t('npcs.col.name') },
                { label: t('npcs.col.level'), align: 'right' },
                { label: t('npcs.col.rank') },
                { label: t('common.col.spawns'), align: 'right' },
              ]}
            >
              {creatures.items.map((creature) => (
                <tr key={creature.id} className={TR_CLASS}>
                  <td className={TD_NAME_CLASS}>
                    <NpcLink
                      id={creature.id}
                      nameZh={creature.nameZh}
                      nameEn={creature.nameEn}
                      rankType={creature.rankType}
                    />
                    {creature.subNameZh && (
                      <span className="ml-2 text-xs text-gold">&lt;{creature.subNameZh}&gt;</span>
                    )}
                    {creature.isBoss && <BossBadge className="ml-2" />}
                  </td>
                  <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                    {formatLevelRange(creature.minLevel, creature.maxLevel)}
                  </td>
                  <td className={TD_CLASS}>
                    {creature.rankType > 0 ? (
                      <span
                        className="inline-flex items-center gap-1.5"
                        style={{ color: rankColor(creature.rankType) }}
                      >
                        <NpcRankIcon rankType={creature.rankType} />
                        {getCreatureRankName(creature.rankType, locale)}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={`${TD_CLASS} text-right font-mono`}>
                    {creature.spawnCount.toLocaleString(locale)}
                  </td>
                </tr>
              ))}
            </DataTable>
            {creatures.total > SUB_PAGE_SIZE && (
              <Pager
                page={creatures.page}
                totalPages={creatureTotalPages}
                onChange={setCreaturePage}
              />
            )}
          </>
        )}
      </Section>

      <Section
        title={t('zones.detail.objects')}
        count={objects ? tn('zones.detail.objectsTotal', objects.total) : undefined}
      >
        {objectsPending && (
          <p className="text-sm text-ink-soft">{t('zones.detail.objectsLoading')}</p>
        )}
        {objects && objects.items.length === 0 && (
          <p className="text-sm text-ink-muted">{t('zones.detail.objectsEmpty')}</p>
        )}
        {objects && objects.items.length > 0 && (
          <>
            <DataTable
              wrapperClassName="rounded-md shadow-none"
              columns={[
                { label: t('objects.col.name') },
                { label: t('objects.col.type') },
                { label: t('common.col.spawns'), align: 'right' },
              ]}
            >
              {objects.items.map((object) => (
                <tr key={object.id} className={TR_CLASS}>
                  <td className={TD_NAME_CLASS}>
                    <ObjectLink id={object.id} nameZh={object.nameZh} nameEn={object.nameEn} />
                  </td>
                  <td className={TD_CLASS}>
                    {getGameObjectTypeName(object.objectType, locale) || `#${object.objectType}`}
                  </td>
                  <td className={`${TD_CLASS} text-right font-mono`}>
                    {object.spawnCount.toLocaleString(locale)}
                  </td>
                </tr>
              ))}
            </DataTable>
            {objects.total > SUB_PAGE_SIZE && (
              <Pager page={objects.page} totalPages={objectTotalPages} onChange={setObjectPage} />
            )}
          </>
        )}
      </Section>
    </section>
  );
}
