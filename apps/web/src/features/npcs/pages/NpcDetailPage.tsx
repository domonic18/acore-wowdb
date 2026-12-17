import {
  CU_FLAGS,
  formatMoney,
  getCreatureRankName,
  getNpcFlagLabels,
  getReactionName,
  getUnitClassName,
  NPC_VENDOR_MASK,
} from '@acore-wowdb/shared';
import { useState } from 'react';
import { useParams } from 'react-router';

import { DropsTable } from '../../../components/DropsTable';
import { EntityLinks } from '../../../components/EntityLinks';
import { EntityModelPanel } from '../../../components/EntityModelPanel';
import { EntityPreviewsPanel } from '../../../components/EntityPreviewsPanel';
import { EntityQuestsPanel } from '../../../components/EntityQuests';
import { ItemIcon } from '../../../components/ItemIcon';
import { BossBadge, NpcRankIcon } from '../../../components/NpcRankIcon';
import { Pager } from '../../../components/Pager';
import { SideLabel } from '../../../components/SideIcon';
import { SpawnMapPanel } from '../../../components/SpawnMapPanel';
import { SpawnsTable } from '../../../components/SpawnsTable';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { Badge } from '../../../components/ui/Badge';
import { FactGrid, type Fact } from '../../../components/ui/Detail';
import { DetailLoading, DetailStatus } from '../../../components/ui/DetailStatus';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Section } from '../../../components/ui/Section';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { VendorPrice, VendorRestock, VendorStock } from '../../../components/VendorCells';
import { ZoneLink } from '../../../components/ZoneLink';
import { ApiError } from '../../../lib/api';
import { type MessageKey, LIST_SEPARATOR, useEntityName, useLocale } from '../../../lib/i18n';
import { rankColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import {
  useNpcDetail,
  useNpcDrops,
  useNpcQuests,
  useNpcSells,
  useNpcSpawns,
  useNpcTrains,
} from '../hooks';

const SUB_PAGE_SIZE = 20;

const TRAINER_TYPE_KEYS: readonly MessageKey[] = [
  'npcs.detail.trainerType.0',
  'npcs.detail.trainerType.1',
  'npcs.detail.trainerType.2',
  'npcs.detail.trainerType.3',
];

export function NpcDetailPage() {
  const { locale, t, tn } = useLocale();
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;
  const [dropPage, setDropPage] = useState(1);
  const [spawnPage, setSpawnPage] = useState(1);
  const [sellPage, setSellPage] = useState(1);

  const { data: npc, isPending, isError, error } = useNpcDetail(id);
  const { data: tooltip } = useTooltip('npc', id, id > 0);
  const { data: drops, isPending: dropsPending } = useNpcDrops(id, dropPage, SUB_PAGE_SIZE);
  const { data: spawns, isPending: spawnsPending } = useNpcSpawns(id, spawnPage, SUB_PAGE_SIZE);
  const { data: quests, isPending: questsPending } = useNpcQuests(id);
  const { data: trains } = useNpcTrains(id);
  const isVendor = npc !== undefined && (npc.npcFlags & NPC_VENDOR_MASK) !== 0;
  const { data: sells, isPending: sellsPending } = useNpcSells(
    id,
    sellPage,
    SUB_PAGE_SIZE,
    isVendor,
  );
  const name = useEntityName(npc?.nameZh ?? '', npc?.nameEn ?? '');
  usePageTitle(npc ? t('npcs.detail.pageTitle', { name: name.primary }) : t('npcs.title'));

  if (id <= 0) {
    return (
      <DetailStatus
        variant="invalid"
        id={id}
        listTo="/npcs"
        backLabelKey="npcs.detail.back"
        invalidKey="npcs.detail.invalidId"
        notFoundKey="npcs.detail.notFound"
        loadFailedKey="npcs.detail.loadFailed"
      />
    );
  }

  if (isPending) {
    return <DetailLoading loadingKey="npcs.detail.loading" />;
  }

  if (isError || !npc) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <DetailStatus
        variant={isNotFound ? 'notFound' : 'error'}
        id={id}
        listTo="/npcs"
        backLabelKey="npcs.detail.back"
        invalidKey="npcs.detail.invalidId"
        notFoundKey="npcs.detail.notFound"
        loadFailedKey="npcs.detail.loadFailed"
      />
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

  const facts: readonly Fact[] = [
    ['npcs.detail.fact.id', `#${npc.id}`],
    [
      'npcs.detail.fact.level',
      npc.minLevel === npc.maxLevel ? String(npc.maxLevel) : `${npc.minLevel} - ${npc.maxLevel}`,
    ],
    [
      'npcs.detail.fact.rank',
      <span key="rank" className="inline-flex items-center gap-1.5" style={{ color }}>
        <NpcRankIcon rankType={npc.rankType} />
        {rankName || '—'}
      </span>,
    ],
    ['npcs.detail.fact.type', npc.typeNameZh || '—'],
    ...(npc.familyNameZh ? ([['npcs.detail.fact.family', npc.familyNameZh]] as const) : []),
    ...(npc.factionId > 0
      ? ([['npcs.detail.fact.faction', detail.factionNameZh || `#${npc.factionId}`]] as const)
      : []),
    ...(npc.side > 0
      ? ([['npcs.detail.fact.side', <SideLabel key="side" side={npc.side} />]] as const)
      : []),
    ...(npc.factionId > 0
      ? ([
          [
            'npcs.detail.fact.reaction',
            t('npcs.detail.reactionLine', {
              alliance: getReactionName(detail.reaction.alliance, locale),
              horde: getReactionName(detail.reaction.horde, locale),
            }),
          ],
        ] as const)
      : []),
    ...(npc.spawnZones.length > 0
      ? ([
          [
            'npcs.detail.fact.location',
            npc.spawnZones.map((zone, idx) => (
              <span key={zone.id}>
                {idx > 0 && LIST_SEPARATOR[locale]}
                <ZoneLink id={zone.id} nameZh={zone.nameZh} nameEn={zone.nameEn} />
              </span>
            )),
          ],
        ] as const)
      : []),
    ...(npc.displayId !== null
      ? ([['npcs.detail.fact.display', `#${npc.displayId}`]] as const)
      : []),
    ...(detail.unitClass > 0
      ? ([
          [
            'npcs.detail.fact.unitClass',
            getUnitClassName(detail.unitClass, locale) || `#${detail.unitClass}`,
          ],
        ] as const)
      : []),
    ...(flagLabels.length > 0
      ? ([['npcs.detail.fact.flags', flagLabels.join(LIST_SEPARATOR[locale])]] as const)
      : []),
  ];

  const attributes: readonly Fact[] = [
    ['npcs.detail.attr.health', String(detail.healthModifier)],
    ...(detail.manaModifier > 0
      ? ([['npcs.detail.attr.mana', String(detail.manaModifier)]] as const)
      : []),
    ['npcs.detail.attr.armor', String(detail.armorModifier)],
    ['npcs.detail.attr.damage', String(detail.damageModifier)],
    ...(detail.baseAttackTime > 0
      ? ([['npcs.detail.attr.attackTime', seconds(detail.baseAttackTime)]] as const)
      : []),
    ...(detail.rangeAttackTime > 0
      ? ([['npcs.detail.attr.rangeAttackTime', seconds(detail.rangeAttackTime)]] as const)
      : []),
    ['npcs.detail.attr.walk', String(detail.speedWalk)],
    ['npcs.detail.attr.run', String(detail.speedRun)],
    ...(detail.maxGold > 0
      ? ([
          [
            'npcs.detail.attr.money',
            `${formatMoney(detail.minGold, locale)} - ${formatMoney(detail.maxGold, locale)}`,
          ],
        ] as const)
      : []),
  ];

  const hasVariants = npc.baseCreatureId !== null || npc.difficultyIds.length > 0;
  const dropTotalPages = drops ? Math.max(1, Math.ceil(drops.total / drops.pageSize)) : 1;
  const spawnTotalPages = spawns ? Math.max(1, Math.ceil(spawns.total / spawns.pageSize)) : 1;
  const sellTotalPages = sells ? Math.max(1, Math.ceil(sells.total / sells.pageSize)) : 1;

  return (
    <section className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: t('npcs.dbTitle'), to: '/npcs' }, { label: `#${npc.id}` }]}
        icon={<ItemIcon icon={npc.icon} name={name.primary} color={color} size="lg" />}
        title={<span style={{ color }}>{name.primary}</span>}
        subtitle={
          subName !== '' || name.secondary !== '' ? (
            <span className="flex flex-wrap items-baseline gap-x-2">
              {subName !== '' && <span className="text-gold">&lt;{subName}&gt;</span>}
              {name.secondary !== '' && <span>{name.secondary}</span>}
            </span>
          ) : undefined
        }
        meta={
          <>
            {npc.isBoss && <BossBadge />}
            {isUnavailable && <Badge>{t('npcs.detail.noSpawns')}</Badge>}
            {isExcluded && <Badge>{t('common.excluded')}</Badge>}
          </>
        }
        actions={<EntityLinks type="npc" id={npc.id} nameZh={npc.nameZh} nameEn={npc.nameEn} />}
      />

      <EntityModelPanel model={npc.model} />

      <EntityPreviewsPanel previews={npc.previews} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold tracking-wider text-ink-soft uppercase">
            {t('npcs.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded-panel border border-edge bg-panel p-4 text-xs text-ink-muted shadow-panel">
              {t('npcs.detail.tooltipLoading')}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <FactGrid title={t('npcs.detail.basicInfo')} facts={facts} />
          <FactGrid
            title={t('npcs.detail.combat')}
            facts={attributes.map(
              ([labelKey, value]) =>
                [labelKey, <span className="font-mono">{value}</span>] as const,
            )}
          />

          {hasVariants && (
            <Section title={t('npcs.detail.variants')}>
              <p className="mb-2 text-xs text-ink-muted">{t('npcs.detail.variantsHint')}</p>
              <div className="flex flex-wrap gap-2">
                {npc.baseCreatureId !== null && (
                  <span className="rounded-md border border-edge-subtle bg-canvas px-3 py-1.5 text-sm">
                    <NpcLink
                      id={npc.baseCreatureId}
                      nameZh={t('npcs.detail.baseForm', { id: npc.baseCreatureId })}
                    />
                  </span>
                )}
                {npc.difficultyIds.map((variantId) => (
                  <span
                    key={variantId}
                    className="rounded-md border border-edge-subtle bg-canvas px-3 py-1.5 text-sm transition-colors duration-150 hover:border-gold-dim"
                  >
                    <NpcLink id={variantId} nameZh={t('npcs.detail.variant', { id: variantId })} />
                  </span>
                ))}
              </div>
            </Section>
          )}
        </div>
      </div>

      <Section
        title={t('npcs.detail.drops')}
        count={drops && t('npcs.detail.dropsTotal', { count: drops.total.toLocaleString(locale) })}
      >
        {dropsPending && <p className="text-sm text-ink-soft">{t('npcs.detail.dropsLoading')}</p>}
        {drops && drops.items.length === 0 && (
          <p className="text-sm text-ink-muted">{t('npcs.detail.dropsEmpty')}</p>
        )}
        {drops && drops.items.length > 0 && (
          <>
            <DropsTable drops={drops.items} />
            {drops.total > SUB_PAGE_SIZE && (
              <Pager page={drops.page} totalPages={dropTotalPages} onChange={setDropPage} />
            )}
          </>
        )}
      </Section>

      {isVendor && (
        <Section
          title={t('npcs.detail.sells')}
          count={sells && tn('npcs.detail.sellsTotal', sells.total)}
        >
          {sellsPending && <p className="text-sm text-ink-soft">{t('npcs.detail.sellsLoading')}</p>}
          {sells && sells.items.length === 0 && (
            <p className="text-sm text-ink-muted">{t('npcs.detail.sellsEmpty')}</p>
          )}
          {sells && sells.items.length > 0 && (
            <>
              <DataTable
                wrapperClassName="rounded-md shadow-none"
                columns={[
                  { label: t('common.col.item') },
                  { label: t('common.col.level'), align: 'right' },
                  { label: t('common.col.price') },
                  { label: t('common.col.stock'), align: 'right' },
                  { label: t('common.col.restock'), align: 'right' },
                ]}
              >
                {sells.items.map((sell) => (
                  <tr key={sell.itemId} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>
                      <ItemLink
                        id={sell.itemId}
                        nameZh={sell.nameZh}
                        nameEn={sell.nameEn}
                        quality={sell.quality}
                        icon={sell.icon}
                        showIcon
                      />
                    </td>
                    <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                      {sell.itemLevel}
                    </td>
                    <td className={TD_CLASS}>
                      <VendorPrice
                        buyPrice={sell.buyPrice}
                        honorPoints={sell.honorPoints}
                        arenaPoints={sell.arenaPoints}
                        reqArenaRating={sell.reqArenaRating}
                        reqItems={sell.reqItems}
                      />
                    </td>
                    <td className={`${TD_CLASS} text-right`}>
                      <VendorStock maxCount={sell.maxCount} />
                    </td>
                    <td className={`${TD_CLASS} text-right`}>
                      <VendorRestock incrTimeSec={sell.incrTimeSec} />
                    </td>
                  </tr>
                ))}
              </DataTable>
              {sells.total > SUB_PAGE_SIZE && (
                <Pager page={sells.page} totalPages={sellTotalPages} onChange={setSellPage} />
              )}
            </>
          )}
        </Section>
      )}

      <EntityQuestsPanel quests={quests} pending={questsPending} />

      {trains && trains.spells.length > 0 && (
        <Section
          title={
            <span className="flex flex-wrap items-center gap-2">
              {t('npcs.detail.trains')}
              {trains.trainerType !== null && (
                <Badge>{t(TRAINER_TYPE_KEYS[trains.trainerType] as MessageKey)}</Badge>
              )}
            </span>
          }
          count={tn('npcs.detail.trainsTotal', trains.spells.length)}
        >
          {trains.greetingZh !== '' && <p className="mb-3 text-sm text-ink">{trains.greetingZh}</p>}
          <DataTable
            wrapperClassName="rounded-md shadow-none"
            columns={[
              { label: t('npcs.detail.trainsCol.spell') },
              { label: t('npcs.detail.trainsCol.cost'), align: 'right' },
              { label: t('npcs.detail.trainsCol.reqLevel'), align: 'right' },
              { label: t('npcs.detail.trainsCol.reqSkill') },
              { label: t('npcs.detail.trainsCol.reqAbilities'), align: 'right' },
            ]}
          >
            {trains.spells.map((spell) => (
              <tr key={spell.id} className={TR_CLASS}>
                <td className={TD_NAME_CLASS}>
                  <SpellLink
                    id={spell.id}
                    nameZh={spell.nameZh}
                    nameEn={spell.nameEn}
                    rankZh={spell.rankZh}
                    schoolMask={spell.schoolMask}
                    icon={spell.icon}
                    showIcon
                  />
                  <span className="ml-2 font-mono text-xs text-ink-muted">#{spell.id}</span>
                </td>
                <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                  {spell.cost > 0 ? formatMoney(spell.cost, locale) : '—'}
                </td>
                <td className={`${TD_CLASS} text-right font-mono`}>
                  {spell.reqLevel > 0 ? spell.reqLevel : '—'}
                </td>
                <td className={`${TD_CLASS} text-xs`}>
                  {spell.reqSkillId > 0
                    ? `#${spell.reqSkillId}${spell.reqSkillValue > 0 ? ` (${spell.reqSkillValue})` : ''}`
                    : '—'}
                </td>
                <td className={`${TD_CLASS} text-right font-mono text-xs`}>
                  {spell.reqAbilities.length > 0
                    ? spell.reqAbilities.map((abilityId) => `#${abilityId}`).join(', ')
                    : '—'}
                </td>
              </tr>
            ))}
          </DataTable>
        </Section>
      )}

      <Section
        title={t('npcs.detail.spawns')}
        count={
          spawns && t('npcs.detail.spawnsTotal', { count: spawns.total.toLocaleString(locale) })
        }
      >
        {spawnsPending && <p className="text-sm text-ink-soft">{t('npcs.detail.spawnsLoading')}</p>}
        {spawns && spawns.items.length === 0 && (
          <p className="text-sm text-ink-muted">{t('npcs.detail.spawnsEmpty')}</p>
        )}
        {spawns && spawns.items.length > 0 && (
          <div className="space-y-4">
            <SpawnMapPanel spawns={spawns.items} />
            <SpawnsTable spawns={spawns.items} />
            {spawns.total > SUB_PAGE_SIZE && (
              <Pager page={spawns.page} totalPages={spawnTotalPages} onChange={setSpawnPage} />
            )}
          </div>
        )}
      </Section>
    </section>
  );
}
