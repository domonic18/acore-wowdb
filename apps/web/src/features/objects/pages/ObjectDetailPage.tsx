import {
  formatMoney,
  getGameObjectTypeName,
  type Locale,
  type ObjectDetail,
} from '@acore-wowdb/shared';
import { type ReactNode, useState } from 'react';
import { Link, useParams } from 'react-router';

import { DropsTable } from '../../../components/DropsTable';
import { EntityLinks } from '../../../components/EntityLinks';
import { EntityQuestsPanel } from '../../../components/EntityQuests';
import { Pager } from '../../../components/Pager';
import { SpawnsTable } from '../../../components/SpawnsTable';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { useTooltip } from '../../../components/tooltip/hooks';
import { ZoneLink } from '../../../components/ZoneLink';
import { ApiError } from '../../../lib/api';
import { type MessageKey, useEntityName, useLocale } from '../../../lib/i18n';
import { usePageTitle } from '../../../lib/use-page-title';
import { useObjectDetail, useObjectLoot, useObjectQuests, useObjectSpawns } from '../hooks';

const SUB_PAGE_SIZE = 20;

type Fact = readonly [label: MessageKey, value: ReactNode];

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
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">{t('objects.detail.invalidId')}</p>
        <Link to="/objects" className="text-sm text-[#ffd100] hover:underline">
          {t('objects.detail.back')}
        </Link>
      </section>
    );
  }

  if (isPending) {
    return <p className="py-6 text-sm text-[#a39f93]">{t('objects.detail.loading')}</p>;
  }

  if (isError || !object) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">
          {isNotFound ? t('objects.detail.notFound', { id }) : t('objects.detail.loadFailed')}
        </p>
        <Link to="/objects" className="text-sm text-[#ffd100] hover:underline">
          {t('objects.detail.back')}
        </Link>
      </section>
    );
  }

  const facts: readonly Fact[] = buildFacts(object, locale);
  const lootTotalPages = loot ? Math.max(1, Math.ceil(loot.total / loot.pageSize)) : 1;
  const spawnTotalPages = spawns ? Math.max(1, Math.ceil(spawns.total / spawns.pageSize)) : 1;

  return (
    <section className="space-y-6">
      <div className="text-xs text-[#a39f93]">
        <Link to="/objects" className="hover:text-[#ffd100]">
          {t('objects.dbTitle')}
        </Link>
        <span className="mx-2">/</span>
        <span>#{object.id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-2xl font-bold leading-tight text-[#ffffff]">{name.primary}</h1>
          {name.secondary !== '' && <p className="text-sm text-[#a39f93]">{name.secondary}</p>}
          <p className="text-xs text-[#7d7a70]">
            {getGameObjectTypeName(object.objectType, locale) || `#${object.objectType}`}
          </p>
        </div>
        <EntityLinks
          type="object"
          id={object.id}
          nameZh={object.nameZh}
          nameEn={object.nameEn}
          className="ml-auto self-start"
        />
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a39f93]">
            {t('objects.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4 text-xs text-[#7d7a70]">
              {t('objects.detail.tooltipLoading')}
            </div>
          )}
        </div>

        <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
          <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('objects.detail.basicInfo')}</h2>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {facts.map(([labelKey, value]) => (
              <div key={labelKey} className="flex flex-col">
                <dt className="text-xs text-[#7d7a70]">{t(labelKey)}</dt>
                <dd className="text-[#e6e1d3]">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">{t('objects.detail.spawns')}</h2>
          {spawns && (
            <span className="text-xs text-[#a39f93]">
              {t('objects.detail.spawnsTotal', { count: spawns.total.toLocaleString(locale) })}
            </span>
          )}
        </div>
        {spawnsPending && (
          <p className="text-sm text-[#a39f93]">{t('objects.detail.spawnsLoading')}</p>
        )}
        {spawns && spawns.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">{t('objects.detail.spawnsEmpty')}</p>
        )}
        {spawns && spawns.items.length > 0 && (
          <>
            <SpawnsTable spawns={spawns.items} />
            {spawns.total > SUB_PAGE_SIZE && (
              <Pager page={spawns.page} totalPages={spawnTotalPages} onChange={setSpawnPage} />
            )}
          </>
        )}
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">{t('objects.detail.loot')}</h2>
          {loot && (
            <span className="text-xs text-[#a39f93]">
              {t('objects.detail.lootTotal', { count: loot.total.toLocaleString(locale) })}
            </span>
          )}
        </div>
        {lootPending && <p className="text-sm text-[#a39f93]">{t('objects.detail.lootLoading')}</p>}
        {loot && loot.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">{t('objects.detail.lootEmpty')}</p>
        )}
        {loot && loot.items.length > 0 && (
          <>
            <DropsTable drops={loot.items} />
            {loot.total > SUB_PAGE_SIZE && (
              <Pager page={loot.page} totalPages={lootTotalPages} onChange={setLootPage} />
            )}
          </>
        )}
      </div>

      <EntityQuestsPanel quests={quests} pending={questsPending} />
    </section>
  );
}
