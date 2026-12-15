import {
  CU_FLAGS,
  formatDuration,
  formatMoney,
  formatPercent,
  getCreatureRankName,
  getNpcFlagLabels,
  getUnitClassName,
  type NpcDrop,
  type NpcSpawn,
} from '@acore-wowdb/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { EntityLinks } from '../../../components/EntityLinks';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { ApiError } from '../../../lib/api';
import { LIST_SEPARATOR, useEntityName, useLocale } from '../../../lib/i18n';
import { rankColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useNpcDetail, useNpcDrops, useNpcSpawns } from '../hooks';

const SUB_PAGE_SIZE = 20;

function formatCoordinate(value: number): string {
  return value.toFixed(1);
}

function Pager({
  page,
  totalPages,
  onChange,
}: {
  readonly page: number;
  readonly totalPages: number;
  readonly onChange: (next: number) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="mt-3 flex items-center justify-between text-xs">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(Math.max(1, page - 1))}
        className="cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 hover:border-[#ffd100] disabled:opacity-40"
      >
        {t('common.prevPage')}
      </button>
      <span className="text-[#a39f93]">{t('common.pageStatus', { page, pages: totalPages })}</span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onChange(Math.min(totalPages, page + 1))}
        className="cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 hover:border-[#ffd100] disabled:opacity-40"
      >
        {t('common.nextPage')}
      </button>
    </div>
  );
}

function DropsTable({ drops }: { readonly drops: readonly NpcDrop[] }) {
  const { t } = useLocale();
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
            <th className="py-2 pr-3">{t('npcs.detail.col.item')}</th>
            <th className="py-2 pr-3 text-right">{t('npcs.detail.col.level')}</th>
            <th className="py-2 pr-3 text-right">{t('npcs.detail.col.chance')}</th>
            <th className="py-2 pr-3 text-right">{t('npcs.detail.col.count')}</th>
            <th className="py-2 text-right">{t('npcs.detail.col.lootMode')}</th>
          </tr>
        </thead>
        <tbody>
          {drops.map((drop) => (
            <tr key={drop.itemId} className="border-b border-[#1b1e23] last:border-b-0">
              <td className="py-2 pr-3">
                <ItemLink
                  id={drop.itemId}
                  nameZh={drop.nameZh}
                  quality={drop.quality}
                  icon={drop.icon}
                  showIcon
                />
                {drop.isQuestRequired && (
                  <span className="ml-2 rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[11px] text-[#a39f93]">
                    {t('npcs.detail.questItem')}
                  </span>
                )}
              </td>
              <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">{drop.itemLevel}</td>
              <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                {formatPercent(drop.dropChance)}
              </td>
              <td className="py-2 pr-3 text-right font-mono text-[#a39f93]">
                {drop.minCount === drop.maxCount
                  ? drop.minCount
                  : `${drop.minCount} - ${drop.maxCount}`}
              </td>
              <td className="py-2 text-right font-mono text-[#a39f93]">
                {drop.lootMode > 1 ? drop.lootMode : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SpawnsTable({ spawns }: { readonly spawns: readonly NpcSpawn[] }) {
  const { locale, t } = useLocale();
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
            <th className="py-2 pr-3">{t('npcs.detail.col.map')}</th>
            <th className="py-2 pr-3">{t('npcs.detail.col.zone')}</th>
            <th className="py-2 pr-3">{t('npcs.detail.col.coords')}</th>
            <th className="py-2 pr-3">{t('npcs.detail.col.respawn')}</th>
            <th className="py-2 text-right">{t('npcs.detail.col.phase')}</th>
          </tr>
        </thead>
        <tbody>
          {spawns.map((spawn) => (
            <tr key={spawn.id} className="border-b border-[#1b1e23] last:border-b-0">
              <td className="py-2 pr-3 font-mono text-[#e6e1d3]">#{spawn.mapId}</td>
              <td className="py-2 pr-3 font-mono text-[#a39f93]">
                {spawn.zoneId !== null ? `#${spawn.zoneId}` : '—'}
              </td>
              <td className="py-2 pr-3 font-mono text-[#a39f93]">
                {formatCoordinate(spawn.worldX)}, {formatCoordinate(spawn.worldY)},{' '}
                {formatCoordinate(spawn.worldZ)}
              </td>
              <td className="py-2 pr-3 text-[#a39f93]">
                {spawn.respawnSec !== null ? formatDuration(spawn.respawnSec * 1000, locale) : '—'}
              </td>
              <td className="py-2 text-right font-mono text-[#a39f93]">{spawn.phaseMask}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function NpcDetailPage() {
  const { locale, t } = useLocale();
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;
  const [dropPage, setDropPage] = useState(1);
  const [spawnPage, setSpawnPage] = useState(1);

  const { data: npc, isPending, isError, error } = useNpcDetail(id);
  const { data: tooltip } = useTooltip('npc', id, id > 0);
  const { data: drops, isPending: dropsPending } = useNpcDrops(id, dropPage, SUB_PAGE_SIZE);
  const { data: spawns, isPending: spawnsPending } = useNpcSpawns(id, spawnPage, SUB_PAGE_SIZE);
  const name = useEntityName(npc?.nameZh ?? '', npc?.nameEn ?? '');
  usePageTitle(npc ? t('npcs.detail.pageTitle', { name: name.primary }) : t('npcs.title'));

  if (id <= 0) {
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">{t('npcs.detail.invalidId')}</p>
        <Link to="/npcs" className="text-sm text-[#ffd100] hover:underline">
          {t('npcs.detail.back')}
        </Link>
      </section>
    );
  }

  if (isPending) {
    return <p className="py-6 text-sm text-[#a39f93]">{t('npcs.detail.loading')}</p>;
  }

  if (isError || !npc) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">
          {isNotFound ? t('npcs.detail.notFound', { id }) : t('npcs.detail.loadFailed')}
        </p>
        <Link to="/npcs" className="text-sm text-[#ffd100] hover:underline">
          {t('npcs.detail.back')}
        </Link>
      </section>
    );
  }

  const color = rankColor(npc.rankType);
  const rankName = getCreatureRankName(npc.rankType, locale);
  const flagLabels = getNpcFlagLabels(npc.npcFlags, locale);
  const isUnavailable = (npc.cuFlags & CU_FLAGS.UNAVAILABLE) !== 0;
  const isExcluded = (npc.cuFlags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0;
  const { detail } = npc;
  const subName = locale === 'en-US' && npc.subNameEn !== '' ? npc.subNameEn : npc.subNameZh;
  const seconds = (ms: number) => t('common.seconds', { sec: (ms / 1000).toFixed(2) });

  const facts: readonly (readonly [string, string])[] = [
    [t('npcs.detail.fact.id'), `#${npc.id}`],
    [
      t('npcs.detail.fact.level'),
      npc.minLevel === npc.maxLevel ? String(npc.maxLevel) : `${npc.minLevel} - ${npc.maxLevel}`,
    ],
    [t('npcs.detail.fact.rank'), rankName || '—'],
    [t('npcs.detail.fact.type'), npc.typeNameZh || '—'],
    ...(npc.familyNameZh ? ([[t('npcs.detail.fact.family'), npc.familyNameZh]] as const) : []),
    ...(npc.factionId > 0 ? ([[t('npcs.detail.fact.faction'), `#${npc.factionId}`]] as const) : []),
    ...(npc.zoneId !== null ? ([[t('npcs.detail.fact.zone'), `#${npc.zoneId}`]] as const) : []),
    ...(npc.displayId !== null
      ? ([[t('npcs.detail.fact.display'), `#${npc.displayId}`]] as const)
      : []),
    ...(detail.unitClass > 0
      ? ([
          [
            t('npcs.detail.fact.unitClass'),
            getUnitClassName(detail.unitClass, locale) || `#${detail.unitClass}`,
          ],
        ] as const)
      : []),
    ...(flagLabels.length > 0
      ? ([[t('npcs.detail.fact.flags'), flagLabels.join(LIST_SEPARATOR[locale])]] as const)
      : []),
  ];

  const attributes: readonly (readonly [string, string])[] = [
    [t('npcs.detail.attr.health'), String(detail.healthModifier)],
    ...(detail.manaModifier > 0
      ? ([[t('npcs.detail.attr.mana'), String(detail.manaModifier)]] as const)
      : []),
    [t('npcs.detail.attr.armor'), String(detail.armorModifier)],
    [t('npcs.detail.attr.damage'), String(detail.damageModifier)],
    ...(detail.baseAttackTime > 0
      ? ([[t('npcs.detail.attr.attackTime'), seconds(detail.baseAttackTime)]] as const)
      : []),
    ...(detail.rangeAttackTime > 0
      ? ([[t('npcs.detail.attr.rangeAttackTime'), seconds(detail.rangeAttackTime)]] as const)
      : []),
    [t('npcs.detail.attr.walk'), String(detail.speedWalk)],
    [t('npcs.detail.attr.run'), String(detail.speedRun)],
    ...(detail.maxGold > 0
      ? ([
          [
            t('npcs.detail.attr.money'),
            `${formatMoney(detail.minGold, locale)} - ${formatMoney(detail.maxGold, locale)}`,
          ],
        ] as const)
      : []),
  ];

  const hasVariants = npc.baseCreatureId !== null || npc.difficultyIds.length > 0;
  const dropTotalPages = drops ? Math.max(1, Math.ceil(drops.total / drops.pageSize)) : 1;
  const spawnTotalPages = spawns ? Math.max(1, Math.ceil(spawns.total / spawns.pageSize)) : 1;

  return (
    <section className="space-y-6">
      <div className="text-xs text-[#a39f93]">
        <Link to="/npcs" className="hover:text-[#ffd100]">
          {t('npcs.dbTitle')}
        </Link>
        <span className="mx-2">/</span>
        <span>#{npc.id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        <ItemIcon icon={npc.icon} name={name.primary} color={color} size="lg" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold leading-tight" style={{ color }}>
              {name.primary}
            </h1>
            {npc.isBoss && (
              <span className="rounded border border-[#664d1f] bg-[#2a2110] px-2 py-0.5 text-xs text-[#ffd100]">
                {t('common.boss')}
              </span>
            )}
            {isUnavailable && (
              <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-2 py-0.5 text-xs text-[#a39f93]">
                {t('npcs.detail.noSpawns')}
              </span>
            )}
            {isExcluded && (
              <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-2 py-0.5 text-xs text-[#a39f93]">
                {t('common.excluded')}
              </span>
            )}
          </div>
          {subName && <p className="text-sm text-[#ffd100]">&lt;{subName}&gt;</p>}
          {name.secondary !== '' && <p className="text-sm text-[#a39f93]">{name.secondary}</p>}
        </div>
        <EntityLinks
          type="npc"
          id={npc.id}
          nameZh={npc.nameZh}
          nameEn={npc.nameEn}
          className="ml-auto self-start"
        />
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a39f93]">
            {t('npcs.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4 text-xs text-[#7d7a70]">
              {t('npcs.detail.tooltipLoading')}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
            <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('npcs.detail.basicInfo')}</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {facts.map(([label, value]) => (
                <div key={label} className="flex flex-col">
                  <dt className="text-xs text-[#7d7a70]">{label}</dt>
                  <dd className="text-[#e6e1d3]">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
            <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('npcs.detail.combat')}</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {attributes.map(([label, value]) => (
                <div key={label} className="flex flex-col">
                  <dt className="text-xs text-[#7d7a70]">{label}</dt>
                  <dd className="font-mono text-[#e6e1d3]">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {hasVariants && (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
              <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('npcs.detail.variants')}</h2>
              <p className="mb-2 text-xs text-[#7d7a70]">{t('npcs.detail.variantsHint')}</p>
              <div className="flex flex-wrap gap-3">
                {npc.baseCreatureId !== null && (
                  <NpcLink
                    id={npc.baseCreatureId}
                    nameZh={t('npcs.detail.baseForm', { id: npc.baseCreatureId })}
                  />
                )}
                {npc.difficultyIds.map((variantId) => (
                  <NpcLink
                    key={variantId}
                    id={variantId}
                    nameZh={t('npcs.detail.variant', { id: variantId })}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">{t('npcs.detail.drops')}</h2>
          {drops && (
            <span className="text-xs text-[#a39f93]">
              {t('npcs.detail.dropsTotal', { count: drops.total.toLocaleString(locale) })}
            </span>
          )}
        </div>
        {dropsPending && <p className="text-sm text-[#a39f93]">{t('npcs.detail.dropsLoading')}</p>}
        {drops && drops.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">{t('npcs.detail.dropsEmpty')}</p>
        )}
        {drops && drops.items.length > 0 && (
          <>
            <DropsTable drops={drops.items} />
            {drops.total > SUB_PAGE_SIZE && (
              <Pager page={drops.page} totalPages={dropTotalPages} onChange={setDropPage} />
            )}
          </>
        )}
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">{t('npcs.detail.spawns')}</h2>
          {spawns && (
            <span className="text-xs text-[#a39f93]">
              {t('npcs.detail.spawnsTotal', { count: spawns.total.toLocaleString(locale) })}
            </span>
          )}
        </div>
        {spawnsPending && (
          <p className="text-sm text-[#a39f93]">{t('npcs.detail.spawnsLoading')}</p>
        )}
        {spawns && spawns.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">{t('npcs.detail.spawnsEmpty')}</p>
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
    </section>
  );
}
