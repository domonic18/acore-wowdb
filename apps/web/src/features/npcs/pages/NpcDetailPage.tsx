import {
  CU_FLAGS,
  formatMoney,
  getCreatureRankName,
  getNpcFlagLabels,
  getReactionName,
  getSideName,
  getUnitClassName,
  NPC_VENDOR_MASK,
} from '@acore-wowdb/shared';
import { type ReactNode, useState } from 'react';
import { Link, useParams } from 'react-router';

import { DropsTable } from '../../../components/DropsTable';
import { EntityLinks } from '../../../components/EntityLinks';
import { EntityQuestsPanel } from '../../../components/EntityQuests';
import { EntityModelPanel } from '../../../components/EntityModelPanel';
import { EntityPreviewsPanel } from '../../../components/EntityPreviewsPanel';
import { EntitySoundsPanel } from '../../../components/EntitySounds';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { Pager } from '../../../components/Pager';
import { SpawnsTable } from '../../../components/SpawnsTable';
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

type Fact = readonly [labelKey: MessageKey, value: ReactNode];

function FactGrid({
  facts,
  title,
  mono = false,
}: {
  readonly title: string;
  readonly facts: readonly Fact[];
  readonly mono?: boolean;
}) {
  const { t } = useLocale();
  return (
    <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{title}</h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        {facts.map(([labelKey, value]) => (
          <div key={labelKey} className="flex flex-col">
            <dt className="text-xs text-[#7d7a70]">{t(labelKey)}</dt>
            <dd className={`text-[#e6e1d3] ${mono ? 'font-mono' : ''}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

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

  const facts: readonly Fact[] = [
    ['npcs.detail.fact.id', `#${npc.id}`],
    [
      'npcs.detail.fact.level',
      npc.minLevel === npc.maxLevel ? String(npc.maxLevel) : `${npc.minLevel} - ${npc.maxLevel}`,
    ],
    ['npcs.detail.fact.rank', rankName || '—'],
    ['npcs.detail.fact.type', npc.typeNameZh || '—'],
    ...(npc.familyNameZh ? ([['npcs.detail.fact.family', npc.familyNameZh]] as const) : []),
    ...(npc.factionId > 0
      ? ([['npcs.detail.fact.faction', detail.factionNameZh || `#${npc.factionId}`]] as const)
      : []),
    ...(npc.side > 0 ? ([['npcs.detail.fact.side', getSideName(npc.side, locale)]] as const) : []),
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

      <EntityModelPanel model={npc.model} />

      <EntityPreviewsPanel previews={npc.previews} />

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
          <FactGrid title={t('npcs.detail.basicInfo')} facts={facts} />
          <FactGrid title={t('npcs.detail.combat')} facts={attributes} mono />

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

      {isVendor && (
        <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-[#ffd100]">{t('npcs.detail.sells')}</h2>
            {sells && (
              <span className="text-xs text-[#a39f93]">
                {tn('npcs.detail.sellsTotal', sells.total)}
              </span>
            )}
          </div>
          {sellsPending && (
            <p className="text-sm text-[#a39f93]">{t('npcs.detail.sellsLoading')}</p>
          )}
          {sells && sells.items.length === 0 && (
            <p className="text-sm text-[#7d7a70]">{t('npcs.detail.sellsEmpty')}</p>
          )}
          {sells && sells.items.length > 0 && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                      <th className="py-2 pr-3">{t('common.col.item')}</th>
                      <th className="py-2 pr-3 text-right">{t('common.col.level')}</th>
                      <th className="py-2 pr-3">{t('common.col.price')}</th>
                      <th className="py-2 pr-3 text-right">{t('common.col.stock')}</th>
                      <th className="py-2 text-right">{t('common.col.restock')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sells.items.map((sell) => (
                      <tr key={sell.itemId} className="border-b border-[#1b1e23] last:border-b-0">
                        <td className="py-2 pr-3">
                          <ItemLink
                            id={sell.itemId}
                            nameZh={sell.nameZh}
                            nameEn={sell.nameEn}
                            quality={sell.quality}
                            icon={sell.icon}
                            showIcon
                          />
                        </td>
                        <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                          {sell.itemLevel}
                        </td>
                        <td className="py-2 pr-3">
                          <VendorPrice
                            buyPrice={sell.buyPrice}
                            honorPoints={sell.honorPoints}
                            arenaPoints={sell.arenaPoints}
                            reqArenaRating={sell.reqArenaRating}
                            reqItems={sell.reqItems}
                          />
                        </td>
                        <td className="py-2 pr-3 text-right">
                          <VendorStock maxCount={sell.maxCount} />
                        </td>
                        <td className="py-2 text-right">
                          <VendorRestock incrTimeSec={sell.incrTimeSec} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {sells.total > SUB_PAGE_SIZE && (
                <Pager page={sells.page} totalPages={sellTotalPages} onChange={setSellPage} />
              )}
            </>
          )}
        </div>
      )}

      <EntityQuestsPanel quests={quests} pending={questsPending} />

      <EntitySoundsPanel kind="npc" sounds={npc.sounds ?? []} />

      {trains && trains.spells.length > 0 && (
        <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#ffd100]">
              {t('npcs.detail.trains')}
              {trains.trainerType !== null && (
                <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[10px] font-normal text-[#a39f93]">
                  {t(TRAINER_TYPE_KEYS[trains.trainerType] as MessageKey)}
                </span>
              )}
            </h2>
            <span className="text-xs text-[#a39f93]">
              {tn('npcs.detail.trainsTotal', trains.spells.length)}
            </span>
          </div>
          {trains.greetingZh !== '' && (
            <p className="mb-3 text-sm text-[#e6e1d3]">{trains.greetingZh}</p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                  <th className="py-2 pr-3">{t('npcs.detail.trainsCol.spell')}</th>
                  <th className="py-2 pr-3 text-right">{t('npcs.detail.trainsCol.cost')}</th>
                  <th className="py-2 pr-3 text-right">{t('npcs.detail.trainsCol.reqLevel')}</th>
                  <th className="py-2 pr-3">{t('npcs.detail.trainsCol.reqSkill')}</th>
                  <th className="py-2 text-right">{t('npcs.detail.trainsCol.reqAbilities')}</th>
                </tr>
              </thead>
              <tbody>
                {trains.spells.map((spell) => (
                  <tr key={spell.id} className="border-b border-[#1b1e23] last:border-b-0">
                    <td className="py-2 pr-3">
                      <SpellLink
                        id={spell.id}
                        nameZh={spell.nameZh}
                        nameEn={spell.nameEn}
                        rankZh={spell.rankZh}
                        schoolMask={spell.schoolMask}
                        icon={spell.icon}
                        showIcon
                      />
                      <span className="ml-2 font-mono text-xs text-[#7d7a70]">#{spell.id}</span>
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                      {spell.cost > 0 ? formatMoney(spell.cost, locale) : '—'}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-[#a39f93]">
                      {spell.reqLevel > 0 ? spell.reqLevel : '—'}
                    </td>
                    <td className="py-2 pr-3 text-xs text-[#a39f93]">
                      {spell.reqSkillId > 0
                        ? `#${spell.reqSkillId}${spell.reqSkillValue > 0 ? ` (${spell.reqSkillValue})` : ''}`
                        : '—'}
                    </td>
                    <td className="py-2 text-right font-mono text-xs text-[#a39f93]">
                      {spell.reqAbilities.length > 0
                        ? spell.reqAbilities.map((abilityId) => `#${abilityId}`).join(', ')
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
