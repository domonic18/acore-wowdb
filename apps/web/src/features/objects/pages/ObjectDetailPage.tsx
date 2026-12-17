import {
  formatMoney,
  getGameObjectTypeName,
  type Locale,
  type ObjectDetail,
} from '@acore-wowdb/shared';
import { useState } from 'react';
import { useParams } from 'react-router';

import { DropsTable } from '../../../components/DropsTable';
import { EntityLinks } from '../../../components/EntityLinks';
import { EntityQuestsPanel } from '../../../components/EntityQuests';
import { Pager } from '../../../components/Pager';
import { SpawnMapPanel } from '../../../components/SpawnMapPanel';
import { SpawnsTable } from '../../../components/SpawnsTable';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { useTooltip } from '../../../components/tooltip/hooks';
import { DetailLoading, DetailStatus } from '../../../components/ui/DetailStatus';
import { FactGrid, type Fact } from '../../../components/ui/Detail';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Section } from '../../../components/ui/Section';
import { ZoneLink } from '../../../components/ZoneLink';
import { ApiError } from '../../../lib/api';
import { useEntityName, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { useObjectDetail, useObjectLoot, useObjectQuests, useObjectSpawns } from '../hooks';

const SUB_PAGE_SIZE = 20;

function buildFacts(object: ObjectDetail, locale: Locale): readonly Fact[] {
  const { detail } = object;
  return [
    ['objects.detail.fact.id', `#${object.id}`],
    [
      'objects.detail.fact.type',
      getGameObjectTypeName(object.objectType, locale) || `#${object.objectType}`,
    ],
    ...(object.zoneId !== null
      ? ([
          [
            'objects.detail.fact.zone',
            <ZoneLink
              key="zone"
              id={object.zoneId}
              nameZh={object.zoneNameZh || `#${object.zoneId}`}
              nameEn={object.zoneNameEn}
            />,
          ],
        ] as const)
      : []),
    ...(object.reqSkillId > 0
      ? ([
          [
            'objects.detail.fact.skill',
            detail.reqSkillNameZh
              ? `${detail.reqSkillNameZh} (${object.reqSkillValue})`
              : `#${object.reqSkillId} (${object.reqSkillValue})`,
          ],
        ] as const)
      : []),
    ...(detail.lockId > 0 ? ([['objects.detail.fact.lock', `#${detail.lockId}`]] as const) : []),
    ...(detail.faction > 0
      ? ([['objects.detail.fact.faction', `#${detail.faction}`]] as const)
      : []),
    ...(detail.size !== 1 ? ([['objects.detail.fact.size', String(detail.size)]] as const) : []),
    ...(detail.maxGold > 0
      ? ([
          [
            'objects.detail.fact.money',
            `${formatMoney(detail.minGold, locale)} - ${formatMoney(detail.maxGold, locale)}`,
          ],
        ] as const)
      : []),
    ...(detail.castBarCaptionZh
      ? ([['objects.detail.fact.caption', detail.castBarCaptionZh]] as const)
      : []),
    ...(object.displayId > 0
      ? ([['objects.detail.fact.display', `#${object.displayId}`]] as const)
      : []),
  ];
}

export function ObjectDetailPage() {
  const { locale, t } = useLocale();
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;
  const [lootPage, setLootPage] = useState(1);
  const [spawnPage, setSpawnPage] = useState(1);

  const { data: object, isPending, isError, error } = useObjectDetail(id);
  const { data: tooltip } = useTooltip('object', id, id > 0);
  const { data: loot, isPending: lootPending } = useObjectLoot(id, lootPage, SUB_PAGE_SIZE);
  const { data: spawns, isPending: spawnsPending } = useObjectSpawns(id, spawnPage, SUB_PAGE_SIZE);
  const { data: quests, isPending: questsPending } = useObjectQuests(id);
  const name = useEntityName(object?.nameZh ?? '', object?.nameEn ?? '');
  usePageTitle(object ? t('objects.detail.pageTitle', { name: name.primary }) : t('objects.title'));

  if (id <= 0) {
    return (
      <DetailStatus
        variant="invalid"
        id={id}
        listTo="/objects"
        backLabelKey="objects.detail.back"
        invalidKey="objects.detail.invalidId"
        notFoundKey="objects.detail.notFound"
        loadFailedKey="objects.detail.loadFailed"
      />
    );
  }

  if (isPending) {
    return <DetailLoading loadingKey="objects.detail.loading" />;
  }

  if (isError || !object) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <DetailStatus
        variant={isNotFound ? 'notFound' : 'error'}
        id={id}
        listTo="/objects"
        backLabelKey="objects.detail.back"
        invalidKey="objects.detail.invalidId"
        notFoundKey="objects.detail.notFound"
        loadFailedKey="objects.detail.loadFailed"
      />
    );
  }

  const facts = buildFacts(object, locale);
  const lootTotalPages = loot ? Math.max(1, Math.ceil(loot.total / loot.pageSize)) : 1;
  const spawnTotalPages = spawns ? Math.max(1, Math.ceil(spawns.total / spawns.pageSize)) : 1;
  const typeName = getGameObjectTypeName(object.objectType, locale) || `#${object.objectType}`;

  return (
    <section className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: t('objects.dbTitle'), to: '/objects' }, { label: `#${object.id}` }]}
        title={name.primary}
        subtitle={name.secondary}
        meta={<p className="text-xs text-ink-muted">{typeName}</p>}
        actions={
          <EntityLinks type="object" id={object.id} nameZh={object.nameZh} nameEn={object.nameEn} />
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold tracking-wider text-ink-soft uppercase">
            {t('objects.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded-panel border border-edge bg-panel p-4 text-xs text-ink-muted shadow-panel">
              {t('objects.detail.tooltipLoading')}
            </div>
          )}
        </div>

        <FactGrid title={t('objects.detail.basicInfo')} facts={facts} />
      </div>

      <Section
        title={t('objects.detail.spawns')}
        count={
          spawns && t('objects.detail.spawnsTotal', { count: spawns.total.toLocaleString(locale) })
        }
      >
        {spawnsPending && (
          <p className="text-sm text-ink-soft">{t('objects.detail.spawnsLoading')}</p>
        )}
        {spawns && spawns.items.length === 0 && (
          <p className="text-sm text-ink-muted">{t('objects.detail.spawnsEmpty')}</p>
        )}
        {spawns && spawns.items.length > 0 && (
          <div className="space-y-4">
            <SpawnMapPanel spawns={spawns.items} tone="object" />
            <SpawnsTable spawns={spawns.items} />
            {spawns.total > SUB_PAGE_SIZE && (
              <Pager page={spawns.page} totalPages={spawnTotalPages} onChange={setSpawnPage} />
            )}
          </div>
        )}
      </Section>

      <Section
        title={t('objects.detail.loot')}
        count={loot && t('objects.detail.lootTotal', { count: loot.total.toLocaleString(locale) })}
      >
        {lootPending && <p className="text-sm text-ink-soft">{t('objects.detail.lootLoading')}</p>}
        {loot && loot.items.length === 0 && (
          <p className="text-sm text-ink-muted">{t('objects.detail.lootEmpty')}</p>
        )}
        {loot && loot.items.length > 0 && (
          <>
            <DropsTable drops={loot.items} />
            {loot.total > SUB_PAGE_SIZE && (
              <Pager page={loot.page} totalPages={lootTotalPages} onChange={setLootPage} />
            )}
          </>
        )}
      </Section>

      <EntityQuestsPanel quests={quests} pending={questsPending} />
    </section>
  );
}
