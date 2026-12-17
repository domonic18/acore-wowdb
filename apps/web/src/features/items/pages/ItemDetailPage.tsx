import {
  CU_FLAGS,
  formatMoney,
  formatPercent,
  getBondingName,
  getInventoryTypeName,
  getItemClassName,
  getItemSpellTriggerName,
  getItemSubText,
  getQualityName,
  getStatTypeName,
  type ItemRecipes,
  type ItemSource,
  type ItemSpells,
  type Locale,
  type RecipeRef,
  type SourceType,
} from '@acore-wowdb/shared';
import { type ReactNode, useState } from 'react';
import { Link, useParams } from 'react-router';

import { DictLink } from '../../../components/DictLink';
import { EntityLinks } from '../../../components/EntityLinks';
import { ItemQuestsPanel } from '../../../components/EntityQuests';
import { EntityModelPanel } from '../../../components/EntityModelPanel';
import { EntityPreviewsPanel } from '../../../components/EntityPreviewsPanel';
import { EntitySoundsPanel } from '../../../components/EntitySounds';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemSetBonusList } from '../../../components/ItemSetBonusList';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { ObjectLink } from '../../../components/tooltip/ObjectLink';
import { QuestLink } from '../../../components/tooltip/QuestLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { Pager } from '../../../components/Pager';
import { VendorPrice, VendorRestock, VendorStock } from '../../../components/VendorCells';
import { ZoneLink } from '../../../components/ZoneLink';
import { ApiError } from '../../../lib/api';
import { type MessageKey, useEntityName, useLocale } from '../../../lib/i18n';
import { qualityColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import {
  useItemContainedIn,
  useItemDetail,
  useItemDisenchantDrops,
  useItemQuests,
  useItemRecipes,
  useItemSetForItem,
  useItemSpells,
  useItemSources,
  useItemVendors,
  useSameModelItems,
} from '../hooks';

const SUB_PAGE_SIZE = 20;

const SOURCE_LABEL_KEYS: Readonly<Partial<Record<SourceType, MessageKey>>> = {
  drop: 'items.source.drop',
  vendor: 'items.source.vendor',
  quest: 'items.source.quest',
  craft: 'items.source.craft',
  achievement: 'items.source.achievement',
  container: 'items.source.container',
  mining: 'items.source.mining',
  herbalism: 'items.source.herbalism',
  fishing: 'items.source.fishing',
};

const SECTION_CLASS = 'rounded border border-[#2a2d33] bg-[#12151a] p-4';
const SUBHEAD_CLASS = 'mb-1.5 text-xs font-bold tracking-wider text-[#a39f93] uppercase';

function recipeSkillName(recipe: RecipeRef, locale: Locale): string {
  const localized =
    locale === 'en-US'
      ? recipe.skillLineNameEn || recipe.skillLineNameZh
      : recipe.skillLineNameZh || recipe.skillLineNameEn;
  return localized !== '' ? localized : recipe.skillLineId > 0 ? `#${recipe.skillLineId}` : '';
}

function SectionHeader({ title, aside }: { readonly title: string; readonly aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-2">
      <h2 className="text-sm font-bold text-[#ffd100]">{title}</h2>
      {aside !== undefined && <span className="text-xs text-[#a39f93]">{aside}</span>}
    </div>
  );
}

/** 来源引用实体按 refType 渲染站内链接；容器（item）行没有品质快照，退化为纯文本 */
function SourceRef({ src }: { readonly src: ItemSource }) {
  const label = src.refNameZh || src.refNameEn || `${src.refType} #${src.refId}`;
  const nameEn = src.refNameZh ? src.refNameEn : '';
  if (src.refType === 'creature') {
    return <NpcLink id={src.refId} nameZh={label} nameEn={nameEn} />;
  }
  if (src.refType === 'gameobject') {
    return <ObjectLink id={src.refId} nameZh={label} nameEn={nameEn} />;
  }
  if (src.refType === 'zone') {
    return <ZoneLink id={src.refId} nameZh={label} />;
  }
  if (src.refType === 'quest') {
    return <QuestLink id={src.refId} nameZh={label} nameEn={nameEn} />;
  }
  return <span className="text-[#e6e1d3]">{label}</span>;
}

function ItemSpellsSection({ spells }: { readonly spells: ItemSpells }) {
  const { locale, t } = useLocale();
  if (spells.casts.length === 0 && spells.teaches.length === 0) return null;
  return (
    <div className={SECTION_CLASS}>
      <SectionHeader title={t('items.detail.spells')} />
      <div className="space-y-3">
        {spells.casts.length > 0 && (
          <div>
            <h3 className={SUBHEAD_CLASS}>{t('items.spells.casts')}</h3>
            <ul className="flex flex-col gap-1.5 text-sm">
              {spells.casts.map((entry, idx) => (
                <li
                  key={`${entry.trigger}-${entry.spell?.id ?? 0}-${idx}`}
                  className="flex flex-wrap items-center gap-2"
                >
                  {entry.spell !== null ? (
                    <SpellLink
                      id={entry.spell.id}
                      nameZh={entry.spell.nameZh}
                      nameEn={entry.spell.nameEn}
                      rankZh={entry.spell.rankZh}
                      schoolMask={entry.spell.schoolMask}
                      icon={entry.spell.icon}
                      showIcon
                    />
                  ) : (
                    <span className="font-mono text-xs text-[#7d7a70]">—</span>
                  )}
                  <span className="text-xs text-[#7d7a70]">{t('items.spells.trigger')}</span>
                  <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-1.5 py-0.5 text-[10px] text-[#a39f93]">
                    {getItemSpellTriggerName(entry.trigger, locale) || `#${entry.trigger}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {spells.teaches.length > 0 && (
          <div>
            <h3 className={SUBHEAD_CLASS}>{t('items.spells.teaches')}</h3>
            <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
              {spells.teaches.map((spell) => (
                <li key={spell.id}>
                  <SpellLink
                    id={spell.id}
                    nameZh={spell.nameZh}
                    nameEn={spell.nameEn}
                    rankZh={spell.rankZh}
                    schoolMask={spell.schoolMask}
                    icon={spell.icon}
                    showIcon
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function ItemRecipesSection({ recipes }: { readonly recipes: ItemRecipes }) {
  const { locale, t } = useLocale();
  if (recipes.craftedBy.length === 0 && recipes.reagentFor.length === 0) return null;
  return (
    <div className={SECTION_CLASS}>
      <SectionHeader title={t('items.detail.recipes')} />
      <div className="space-y-3">
        {recipes.craftedBy.length > 0 && (
          <div>
            <h3 className={SUBHEAD_CLASS}>{t('items.recipes.craftedBy')}</h3>
            <ul className="flex flex-col gap-2">
              {recipes.craftedBy.map((recipe) => {
                const skillName = recipeSkillName(recipe, locale);
                return (
                  <li key={recipe.id} className="rounded border border-[#2a2d33] bg-[#0b0d10] p-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <SpellLink
                        id={recipe.id}
                        nameZh={recipe.nameZh}
                        nameEn={recipe.nameEn}
                        rankZh={recipe.rankZh}
                        schoolMask={recipe.schoolMask}
                        icon={recipe.icon}
                        showIcon
                      />
                      {skillName !== '' && (
                        <span className="text-xs text-[#a39f93]">
                          {t('items.recipes.skillValue', {
                            name: skillName,
                            value: recipe.reqSkillValue,
                          })}
                        </span>
                      )}
                      <span className="text-xs text-[#7d7a70]">
                        {t('items.recipes.thresholdLine', {
                          orange: recipe.orangeLevel,
                          yellow: recipe.yellowLevel,
                          green: recipe.greenLevel,
                          gray: recipe.grayLevel,
                        })}
                      </span>
                    </div>
                    {recipe.reagents.length > 0 && (
                      <div className="mt-2">
                        <h4 className={SUBHEAD_CLASS}>{t('items.recipes.reagents')}</h4>
                        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
                          {recipe.reagents.map((reagent) => (
                            <li key={reagent.itemId} className="flex items-center gap-1">
                              <ItemLink
                                id={reagent.itemId}
                                nameZh={reagent.nameZh}
                                nameEn={reagent.nameEn}
                                quality={reagent.quality}
                                icon={reagent.icon}
                                showIcon
                              />
                              {reagent.count > 1 && (
                                <span className="font-mono text-xs text-[#a39f93]">
                                  ×{reagent.count}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {recipes.reagentFor.length > 0 && (
          <div>
            <h3 className={SUBHEAD_CLASS}>{t('items.recipes.reagentFor')}</h3>
            <ul className="flex flex-col gap-1.5 text-sm">
              {recipes.reagentFor.map((recipe) => {
                const skillName = recipeSkillName(recipe, locale);
                return (
                  <li key={recipe.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <SpellLink
                      id={recipe.id}
                      nameZh={recipe.nameZh}
                      nameEn={recipe.nameEn}
                      rankZh={recipe.rankZh}
                      schoolMask={recipe.schoolMask}
                      icon={recipe.icon}
                      showIcon
                    />
                    {skillName !== '' && (
                      <span className="text-xs text-[#a39f93]">
                        {t('items.recipes.skillValue', {
                          name: skillName,
                          value: recipe.reqSkillValue,
                        })}
                      </span>
                    )}
                    <span className="text-xs text-[#7d7a70]">
                      {t('items.recipes.product')} #{recipe.productItemId}
                      {recipe.productCount > 1 ? ` ×${recipe.productCount}` : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export function ItemDetailPage() {
  const { locale, t, tn } = useLocale();
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;
  const [sourcePage, setSourcePage] = useState(1);
  const [vendorPage, setVendorPage] = useState(1);
  const [containedPage, setContainedPage] = useState(1);

  const { data: item, isPending, isError, error } = useItemDetail(id);
  const { data: tooltip } = useTooltip('item', id, id > 0);
  const { data: sources, isPending: sourcesPending } = useItemSources(
    id,
    sourcePage,
    SUB_PAGE_SIZE,
  );
  const { data: sameModel } = useSameModelItems(id, item?.displayId ?? 0);
  const { data: disenchantDrops, isPending: disenchantPending } = useItemDisenchantDrops(
    id,
    item?.detail.disenchantId ?? 0,
  );
  const { data: vendors } = useItemVendors(id, vendorPage, SUB_PAGE_SIZE);
  const { data: containedIn } = useItemContainedIn(id, containedPage, SUB_PAGE_SIZE);
  const { data: quests, isPending: questsPending } = useItemQuests(id);
  const { data: itemSpells } = useItemSpells(id);
  const { data: itemRecipes } = useItemRecipes(id);
  const { data: itemSetForItem } = useItemSetForItem(id);
  const name = useEntityName(item?.nameZh ?? '', item?.nameEn ?? '');
  usePageTitle(item ? t('items.detail.pageTitle', { name: name.primary }) : t('items.title'));

  if (id <= 0) {
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">{t('items.detail.invalidId')}</p>
        <Link to="/items" className="text-sm text-[#ffd100] hover:underline">
          {t('items.detail.back')}
        </Link>
      </section>
    );
  }

  if (isPending) {
    return <p className="py-6 text-sm text-[#a39f93]">{t('items.detail.loading')}</p>;
  }

  if (isError || !item) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">
          {isNotFound ? t('items.detail.notFound', { id }) : t('items.detail.loadFailed')}
        </p>
        <Link to="/items" className="text-sm text-[#ffd100] hover:underline">
          {t('items.detail.back')}
        </Link>
      </section>
    );
  }

  const subText =
    getItemSubText(item.itemClass, item.itemSubclass, item.inventoryType, locale) ||
    getItemClassName(item.itemClass, locale);
  const slotName = getInventoryTypeName(item.inventoryType, locale);
  const bondingName = getBondingName(item.bonding, locale);
  const isUnavailable = (item.cuFlags & CU_FLAGS.UNAVAILABLE) !== 0;
  const isExcluded = (item.cuFlags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0;

  const itemSet = itemSetForItem?.itemSet ?? null;
  const facts: readonly (readonly [string, ReactNode])[] = [
    [t('items.detail.fact.id'), `#${item.id}`],
    [t('items.detail.fact.quality'), getQualityName(item.quality, locale)],
    [t('items.detail.fact.ilvl'), String(item.itemLevel)],
    [
      t('items.detail.fact.reqLevel'),
      item.requiredLevel > 0 ? String(item.requiredLevel) : t('common.none'),
    ],
    [t('items.detail.fact.category'), subText || '—'],
    ...(slotName ? ([[t('items.detail.fact.slot'), slotName]] as const) : []),
    ...(bondingName ? ([[t('items.detail.fact.bonding'), bondingName]] as const) : []),
    ...(item.armor > 0 ? ([[t('items.detail.fact.armor'), `${item.armor}`]] as const) : []),
    ...(item.dps !== null ? ([[t('items.detail.fact.dps'), item.dps.toFixed(2)]] as const) : []),
    ...(item.delay > 0
      ? ([
          [
            t('items.detail.fact.speed'),
            t('common.seconds', { sec: (item.delay / 1000).toFixed(2) }),
          ],
        ] as const)
      : []),
    ...(item.detail.maxDurability > 0
      ? ([[t('items.detail.fact.durability'), String(item.detail.maxDurability)]] as const)
      : []),
    ...(item.detail.stackable > 1
      ? ([[t('items.detail.fact.stackable'), String(item.detail.stackable)]] as const)
      : []),
    ...(item.detail.sellPrice > 0
      ? ([[t('items.detail.fact.sellPrice'), formatMoney(item.detail.sellPrice, locale)]] as const)
      : []),
    ...(item.detail.buyPrice > 0
      ? ([[t('items.detail.fact.buyPrice'), formatMoney(item.detail.buyPrice, locale)]] as const)
      : []),
    ...(itemSet
      ? ([
          [
            t('items.detail.fact.itemSet'),
            <DictLink
              key="set"
              type="item_set"
              id={itemSet.id}
              nameZh={itemSet.nameZh}
              nameEn={itemSet.nameEn}
            />,
          ],
        ] as const)
      : item.itemSetId !== null
        ? ([[t('items.detail.fact.itemSet'), `#${item.itemSetId}`]] as const)
        : []),
  ];

  const sourceTotalPages = sources ? Math.max(1, Math.ceil(sources.total / sources.pageSize)) : 1;
  const vendorTotalPages = vendors ? Math.max(1, Math.ceil(vendors.total / vendors.pageSize)) : 1;
  const containedTotalPages = containedIn
    ? Math.max(1, Math.ceil(containedIn.total / containedIn.pageSize))
    : 1;

  return (
    <section className="space-y-6">
      <div className="text-xs text-[#a39f93]">
        <Link to="/items" className="hover:text-[#ffd100]">
          {t('items.dbTitle')}
        </Link>
        <span className="mx-2">/</span>
        <span>#{item.id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        <ItemIcon icon={item.icon} name={name.primary} quality={item.quality} size="lg" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1
              className="text-2xl font-bold leading-tight"
              style={{ color: qualityColor(item.quality) }}
            >
              {name.primary}
            </h1>
            {isUnavailable && (
              <span className="rounded border border-[#664d1f] bg-[#2a2110] px-2 py-0.5 text-xs text-[#ffd100]">
                {t('items.detail.unavailable')}
              </span>
            )}
            {isExcluded && (
              <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-2 py-0.5 text-xs text-[#a39f93]">
                {t('common.excluded')}
              </span>
            )}
          </div>
          {name.secondary !== '' && <p className="text-sm text-[#a39f93]">{name.secondary}</p>}
        </div>
        <EntityLinks
          type="item"
          id={item.id}
          nameZh={item.nameZh}
          nameEn={item.nameEn}
          quality={item.quality}
          className="ml-auto self-start"
        />
      </header>

      <EntityModelPanel model={item.model} />

      <EntityPreviewsPanel previews={item.previews} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#a39f93]">
            {t('items.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4 text-xs text-[#7d7a70]">
              {t('items.detail.tooltipLoading')}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
            <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('items.detail.basicInfo')}</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {facts.map(([label, value]) => (
                <div key={label} className="flex flex-col">
                  <dt className="text-xs text-[#7d7a70]">{label}</dt>
                  <dd className="text-[#e6e1d3]">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {item.detail.statList.length > 0 && (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
              <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('items.detail.stats')}</h2>
              <div className="flex flex-wrap gap-2">
                {item.detail.statList.map((stat, idx) => (
                  <span
                    key={`${stat.type}-${idx}`}
                    className="rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1 text-xs text-[#1eff00]"
                  >
                    {stat.value >= 0 ? `+${stat.value}` : stat.value}{' '}
                    {getStatTypeName(stat.type, locale) ||
                      t('items.detail.statUnknown', { id: stat.type })}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {itemSet && (
        <div className={SECTION_CLASS}>
          <SectionHeader
            title={t('items.detail.itemSet')}
            aside={
              <Link to={`/item-set/${itemSet.id}`} className="text-[#ffd100] hover:underline">
                {t('items.detail.itemSetView')}
              </Link>
            }
          />
          <p className="flex flex-wrap items-baseline gap-3 text-sm">
            <DictLink
              type="item_set"
              id={itemSet.id}
              nameZh={itemSet.nameZh}
              nameEn={itemSet.nameEn}
            />
            <span className="text-xs text-[#7d7a70]">
              {t('dicts.itemSets.pieceCount', { count: itemSet.pieceCount })}
            </span>
          </p>
          {itemSet.bonuses.length > 0 && (
            <div className="mt-3">
              <h3 className={SUBHEAD_CLASS}>{t('items.detail.itemSetBonuses')}</h3>
              <ItemSetBonusList bonuses={itemSet.bonuses} />
            </div>
          )}
        </div>
      )}

      <div className={SECTION_CLASS}>
        <SectionHeader
          title={t('items.detail.sources')}
          aside={
            sources && (
              <span>
                {t('items.detail.sourcesTotal', { count: sources.total.toLocaleString(locale) })}
              </span>
            )
          }
        />

        {sourcesPending && (
          <p className="text-sm text-[#a39f93]">{t('items.detail.sourcesLoading')}</p>
        )}

        {sources && sources.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">{t('items.detail.sourcesEmpty')}</p>
        )}

        {sources && sources.items.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                    <th className="py-2 pr-3">{t('items.detail.sourcesCol.name')}</th>
                    <th className="py-2 pr-3">{t('items.detail.sourcesCol.type')}</th>
                    <th className="py-2 pr-3 text-right">{t('items.detail.sourcesCol.level')}</th>
                    <th className="py-2 text-right">{t('items.detail.sourcesCol.chance')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sources.items.map((src) => (
                    <tr
                      key={`${src.sourceType}:${src.refType}:${src.refId}:${src.difficultyTag}`}
                      className="border-b border-[#1b1e23] last:border-b-0"
                    >
                      <td className="py-2 pr-3">
                        <SourceRef src={src} />
                        <span className="ml-2 font-mono text-xs text-[#7d7a70]">#{src.refId}</span>
                      </td>
                      <td className="py-2 pr-3 text-[#a39f93]">
                        {SOURCE_LABEL_KEYS[src.sourceType]
                          ? t(SOURCE_LABEL_KEYS[src.sourceType] as MessageKey)
                          : src.sourceType}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-[#a39f93]">
                        {src.refLevel > 0 ? src.refLevel : '—'}
                      </td>
                      <td className="py-2 text-right font-mono text-[#ffd100]">
                        {src.dropChance !== null ? formatPercent(src.dropChance) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {sources.total > SUB_PAGE_SIZE && (
              <Pager page={sources.page} totalPages={sourceTotalPages} onChange={setSourcePage} />
            )}
          </>
        )}
      </div>

      {vendors && vendors.total > 0 && (
        <div className={SECTION_CLASS}>
          <SectionHeader
            title={t('items.detail.vendors')}
            aside={tn('items.detail.vendorsTotal', vendors.total)}
          />
          {vendors.items.length > 0 && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                      <th className="py-2 pr-3">{t('common.col.vendor')}</th>
                      <th className="py-2 pr-3">{t('common.col.zone')}</th>
                      <th className="py-2 pr-3">{t('common.col.price')}</th>
                      <th className="py-2 pr-3 text-right">{t('common.col.stock')}</th>
                      <th className="py-2 text-right">{t('common.col.restock')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendors.items.map((vendor) => (
                      <tr
                        key={vendor.creatureId}
                        className="border-b border-[#1b1e23] last:border-b-0"
                      >
                        <td className="py-2 pr-3">
                          <NpcLink
                            id={vendor.creatureId}
                            nameZh={vendor.nameZh}
                            nameEn={vendor.nameEn}
                          />
                          {vendor.subNameZh && (
                            <span className="ml-2 text-xs text-[#ffd100]">
                              &lt;{vendor.subNameZh}&gt;
                            </span>
                          )}
                        </td>
                        <td className="py-2 pr-3 text-xs">
                          {vendor.zoneId !== null ? (
                            <ZoneLink
                              id={vendor.zoneId}
                              nameZh={vendor.zoneNameZh || `#${vendor.zoneId}`}
                              nameEn={vendor.zoneNameEn}
                            />
                          ) : (
                            <span className="text-[#7d7a70]">—</span>
                          )}
                        </td>
                        <td className="py-2 pr-3">
                          <VendorPrice
                            buyPrice={vendor.buyPrice}
                            honorPoints={vendor.honorPoints}
                            arenaPoints={vendor.arenaPoints}
                            reqArenaRating={vendor.reqArenaRating}
                            reqItems={vendor.reqItems}
                          />
                        </td>
                        <td className="py-2 pr-3 text-right">
                          <VendorStock maxCount={vendor.maxCount} />
                        </td>
                        <td className="py-2 text-right">
                          <VendorRestock incrTimeSec={vendor.incrTimeSec} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {vendors.total > SUB_PAGE_SIZE && (
                <Pager page={vendors.page} totalPages={vendorTotalPages} onChange={setVendorPage} />
              )}
            </>
          )}
        </div>
      )}

      {containedIn && containedIn.total > 0 && (
        <div className={SECTION_CLASS}>
          <SectionHeader
            title={t('items.detail.containedIn')}
            aside={tn('items.detail.containedInTotal', containedIn.total)}
          />
          {containedIn.items.length > 0 && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                      <th className="py-2 pr-3">{t('common.col.container')}</th>
                      <th className="py-2 pr-3 text-right">{t('common.col.level')}</th>
                      <th className="py-2 pr-3 text-right">{t('common.col.chance')}</th>
                      <th className="py-2 text-right">{t('common.col.count')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {containedIn.items.map((container) => (
                      <tr
                        key={container.itemId}
                        className="border-b border-[#1b1e23] last:border-b-0"
                      >
                        <td className="py-2 pr-3">
                          <ItemLink
                            id={container.itemId}
                            nameZh={container.nameZh}
                            nameEn={container.nameEn}
                            quality={container.quality}
                            icon={container.icon}
                            showIcon
                          />
                        </td>
                        <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                          {container.itemLevel}
                        </td>
                        <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                          {formatPercent(container.dropChance)}
                        </td>
                        <td className="py-2 text-right font-mono text-[#a39f93]">
                          {container.minCount === container.maxCount
                            ? container.minCount
                            : `${container.minCount} - ${container.maxCount}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {containedIn.total > SUB_PAGE_SIZE && (
                <Pager
                  page={containedIn.page}
                  totalPages={containedTotalPages}
                  onChange={setContainedPage}
                />
              )}
            </>
          )}
        </div>
      )}

      <ItemQuestsPanel quests={quests} pending={questsPending} />

      {itemSpells && <ItemSpellsSection spells={itemSpells} />}

      {itemRecipes && <ItemRecipesSection recipes={itemRecipes} />}

      <EntitySoundsPanel kind="item" sounds={item.sounds ?? []} />

      {item.detail.disenchantId > 0 && (
        <div className={SECTION_CLASS}>
          <SectionHeader
            title={t('items.detail.disenchant')}
            aside={
              item.detail.requiredDisenchantSkill > 0 && (
                <span>
                  {t('items.detail.disenchantSkill', {
                    skill: item.detail.requiredDisenchantSkill,
                  })}
                </span>
              )
            }
          />

          {disenchantPending && (
            <p className="text-sm text-[#a39f93]">{t('items.detail.disenchantLoading')}</p>
          )}
          {disenchantDrops && disenchantDrops.length === 0 && (
            <p className="text-sm text-[#7d7a70]">{t('items.detail.disenchantEmpty')}</p>
          )}
          {disenchantDrops && disenchantDrops.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                    <th className="py-2 pr-3">{t('common.col.item')}</th>
                    <th className="py-2 pr-3 text-right">{t('common.col.level')}</th>
                    <th className="py-2 pr-3 text-right">{t('items.detail.col.chance')}</th>
                    <th className="py-2 text-right">{t('common.col.count')}</th>
                  </tr>
                </thead>
                <tbody>
                  {disenchantDrops.map((drop) => (
                    <tr key={drop.itemId} className="border-b border-[#1b1e23] last:border-b-0">
                      <td className="py-2 pr-3">
                        <ItemLink
                          id={drop.itemId}
                          nameZh={drop.nameZh}
                          quality={drop.quality}
                          icon={drop.icon}
                          showIcon
                        />
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                        {drop.itemLevel}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono text-[#ffd100]">
                        {formatPercent(drop.dropChance)}
                      </td>
                      <td className="py-2 text-right font-mono text-[#a39f93]">
                        {drop.minCount === drop.maxCount
                          ? drop.minCount
                          : `${drop.minCount} - ${drop.maxCount}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {sameModel && sameModel.length > 0 && (
        <div className={SECTION_CLASS}>
          <SectionHeader
            title={t('items.detail.sameModel')}
            aside={t('items.detail.sameModelTotal', {
              count: sameModel.length.toLocaleString(locale),
            })}
          />
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sameModel.map((other) => (
              <li key={other.id} className="flex items-center gap-2 text-sm">
                <ItemLink
                  id={other.id}
                  nameZh={other.nameZh}
                  nameEn={other.nameEn}
                  quality={other.quality}
                  icon={other.icon}
                  showIcon
                />
                <span className="ml-auto shrink-0 font-mono text-xs text-[#a39f93]">
                  {t('items.detail.ilvlShort', { level: other.itemLevel })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
