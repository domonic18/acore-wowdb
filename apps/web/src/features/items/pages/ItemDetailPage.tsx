import {
  CU_FLAGS,
  formatMoney,
  formatPercent,
  getBondingName,
  getAllowableRaceLabels,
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
import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { ClassIconRow } from '../../../components/ClassIcons';
import { CompareToggleButton } from '../../../components/CompareToggleButton';
import { DictLink } from '../../../components/DictLink';
import { EntityLinks } from '../../../components/EntityLinks';
import { EntityModelPanel } from '../../../components/EntityModelPanel';
import { EntityPreviewsPanel } from '../../../components/EntityPreviewsPanel';
import { ItemQuestsPanel } from '../../../components/EntityQuests';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemSetBonusList } from '../../../components/ItemSetBonusList';
import { Pager } from '../../../components/Pager';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { ObjectLink } from '../../../components/tooltip/ObjectLink';
import { QuestLink } from '../../../components/tooltip/QuestLink';
import { SpellLink } from '../../../components/tooltip/SpellLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { Badge } from '../../../components/ui/Badge';
import { FactGrid, SubHead, factsOf, type Fact } from '../../../components/ui/Detail';
import { DetailLoading, DetailStatus } from '../../../components/ui/DetailStatus';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Section } from '../../../components/ui/Section';
import { DataTable, TD_CLASS, TD_NAME_CLASS, TR_CLASS } from '../../../components/ui/Table';
import { VendorPrice, VendorRestock, VendorStock } from '../../../components/VendorCells';
import { ZoneLink } from '../../../components/ZoneLink';
import { ApiError } from '../../../lib/api';
import { classIdsOfMask } from '../../../lib/class-icons';
import { type MessageKey, LIST_SEPARATOR, useEntityName, useLocale } from '../../../lib/i18n';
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

function recipeSkillName(recipe: RecipeRef, locale: Locale): string {
  const localized =
    locale === 'en-US'
      ? recipe.skillLineNameEn || recipe.skillLineNameZh
      : recipe.skillLineNameZh || recipe.skillLineNameEn;
  return localized !== '' ? localized : recipe.skillLineId > 0 ? `#${recipe.skillLineId}` : '';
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
  return <span className="text-ink">{label}</span>;
}

function ItemSpellsSection({ spells }: { readonly spells: ItemSpells }) {
  const { locale, t } = useLocale();
  if (spells.casts.length === 0 && spells.teaches.length === 0) return null;
  return (
    <Section title={t('items.detail.spells')}>
      <div className="space-y-4">
        {spells.casts.length > 0 && (
          <div>
            <SubHead>{t('items.spells.casts')}</SubHead>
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
                    <span className="font-mono text-xs text-ink-muted">—</span>
                  )}
                  <span className="text-xs text-ink-muted">{t('items.spells.trigger')}</span>
                  <Badge>
                    {getItemSpellTriggerName(entry.trigger, locale) || `#${entry.trigger}`}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
        {spells.teaches.length > 0 && (
          <div>
            <SubHead>{t('items.spells.teaches')}</SubHead>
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
    </Section>
  );
}

function ItemRecipesSection({ recipes }: { readonly recipes: ItemRecipes }) {
  const { locale, t } = useLocale();
  if (recipes.craftedBy.length === 0 && recipes.reagentFor.length === 0) return null;
  return (
    <Section title={t('items.detail.recipes')}>
      <div className="space-y-4">
        {recipes.craftedBy.length > 0 && (
          <div>
            <SubHead>{t('items.recipes.craftedBy')}</SubHead>
            <ul className="flex flex-col gap-2">
              {recipes.craftedBy.map((recipe) => {
                const skillName = recipeSkillName(recipe, locale);
                return (
                  <li
                    key={recipe.id}
                    className="rounded-md border border-edge-subtle bg-canvas p-3"
                  >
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
                        <span className="text-xs text-ink-soft">
                          {t('items.recipes.skillValue', {
                            name: skillName,
                            value: recipe.reqSkillValue,
                          })}
                        </span>
                      )}
                      <span className="text-xs text-ink-muted">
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
                        <SubHead>{t('items.recipes.reagents')}</SubHead>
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
                                <span className="font-mono text-xs text-ink-soft">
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
            <SubHead>{t('items.recipes.reagentFor')}</SubHead>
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
                      <span className="text-xs text-ink-soft">
                        {t('items.recipes.skillValue', {
                          name: skillName,
                          value: recipe.reqSkillValue,
                        })}
                      </span>
                    )}
                    <span className="text-xs text-ink-muted">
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
    </Section>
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
      <DetailStatus
        variant="invalid"
        id={id}
        listTo="/items"
        backLabelKey="items.detail.back"
        invalidKey="items.detail.invalidId"
        notFoundKey="items.detail.notFound"
        loadFailedKey="items.detail.loadFailed"
      />
    );
  }

  if (isPending) {
    return <DetailLoading loadingKey="items.detail.loading" />;
  }

  if (isError || !item) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <DetailStatus
        variant={isNotFound ? 'notFound' : 'error'}
        id={id}
        listTo="/items"
        backLabelKey="items.detail.back"
        invalidKey="items.detail.invalidId"
        notFoundKey="items.detail.notFound"
        loadFailedKey="items.detail.loadFailed"
      />
    );
  }

  const subText =
    getItemSubText(item.itemClass, item.itemSubclass, item.inventoryType, locale) ||
    getItemClassName(item.itemClass, locale);
  const slotName = getInventoryTypeName(item.inventoryType, locale);
  const bondingName = getBondingName(item.bonding, locale);
  const isUnavailable = (item.cuFlags & CU_FLAGS.UNAVAILABLE) !== 0;
  const isExcluded = (item.cuFlags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0;
  const raceLabels = getAllowableRaceLabels(item.allowableRaceMask, locale);

  const itemSet = itemSetForItem?.itemSet ?? null;
  const facts = factsOf([
    ['items.detail.fact.id', `#${item.id}`],
    ['items.detail.fact.quality', getQualityName(item.quality, locale)],
    ['items.detail.fact.ilvl', String(item.itemLevel)],
    [
      'items.detail.fact.reqLevel',
      item.requiredLevel > 0 ? String(item.requiredLevel) : t('common.none'),
    ],
    ...(classIdsOfMask(item.allowableClassMask).length > 0
      ? ([
          [
            'items.detail.fact.classes',
            <ClassIconRow key="classes" mask={item.allowableClassMask} />,
          ],
        ] as const)
      : []),
    ...(raceLabels.length > 0
      ? ([['items.detail.fact.races', raceLabels.join(LIST_SEPARATOR[locale])]] as const)
      : []),
    ['items.detail.fact.category', subText || '—'],
    ...(slotName ? ([['items.detail.fact.slot', slotName]] as const) : []),
    ...(bondingName ? ([['items.detail.fact.bonding', bondingName]] as const) : []),
    ...(item.armor > 0 ? ([['items.detail.fact.armor', `${item.armor}`]] as const) : []),
    ...(item.dps !== null ? ([['items.detail.fact.dps', item.dps.toFixed(2)]] as const) : []),
    ...(item.delay > 0
      ? ([
          ['items.detail.fact.speed', t('common.seconds', { sec: (item.delay / 1000).toFixed(2) })],
        ] as const)
      : []),
    ...(item.detail.maxDurability > 0
      ? ([['items.detail.fact.durability', String(item.detail.maxDurability)]] as const)
      : []),
    ...(item.detail.stackable > 1
      ? ([['items.detail.fact.stackable', String(item.detail.stackable)]] as const)
      : []),
    ...(item.detail.sellPrice > 0
      ? ([['items.detail.fact.sellPrice', formatMoney(item.detail.sellPrice, locale)]] as const)
      : []),
    ...(item.detail.buyPrice > 0
      ? ([['items.detail.fact.buyPrice', formatMoney(item.detail.buyPrice, locale)]] as const)
      : []),
    ...(itemSet
      ? ([
          [
            'items.detail.fact.itemSet',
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
        ? ([['items.detail.fact.itemSet', `#${item.itemSetId}`]] as const)
        : []),
  ]) satisfies readonly Fact[];

  const sourceTotalPages = sources ? Math.max(1, Math.ceil(sources.total / sources.pageSize)) : 1;
  const vendorTotalPages = vendors ? Math.max(1, Math.ceil(vendors.total / vendors.pageSize)) : 1;
  const containedTotalPages = containedIn
    ? Math.max(1, Math.ceil(containedIn.total / containedIn.pageSize))
    : 1;

  return (
    <section className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: t('items.dbTitle'), to: '/items' }, { label: `#${item.id}` }]}
        icon={<ItemIcon icon={item.icon} name={name.primary} quality={item.quality} size="lg" />}
        title={<span style={{ color: qualityColor(item.quality) }}>{name.primary}</span>}
        subtitle={name.secondary}
        meta={
          <>
            {isUnavailable && <Badge tone="gold">{t('items.detail.unavailable')}</Badge>}
            {isExcluded && <Badge>{t('common.excluded')}</Badge>}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <CompareToggleButton
              item={{
                id: item.id,
                nameZh: item.nameZh,
                nameEn: item.nameEn,
                icon: item.icon,
                quality: item.quality,
                inventoryType: item.inventoryType,
              }}
            />
            <EntityLinks
              type="item"
              id={item.id}
              nameZh={item.nameZh}
              nameEn={item.nameEn}
              quality={item.quality}
            />
          </div>
        }
      />

      <EntityModelPanel model={item.model} />

      <EntityPreviewsPanel previews={item.previews} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(280px,340px)_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-bold tracking-wider text-ink-soft uppercase">
            {t('items.detail.tooltipPreview')}
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded-panel border border-edge bg-panel p-4 text-xs text-ink-muted shadow-panel">
              {t('items.detail.tooltipLoading')}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <FactGrid title={t('items.detail.basicInfo')} facts={facts} />

          {item.detail.statList.length > 0 && (
            <Section title={t('items.detail.stats')}>
              <div className="flex flex-wrap gap-2">
                {item.detail.statList.map((stat, idx) => (
                  <span
                    key={`${stat.type}-${idx}`}
                    className="rounded-md border border-edge-subtle bg-canvas px-2.5 py-1 text-xs text-success"
                  >
                    {stat.value >= 0 ? `+${stat.value}` : stat.value}{' '}
                    {getStatTypeName(stat.type, locale) ||
                      t('items.detail.statUnknown', { id: stat.type })}
                  </span>
                ))}
              </div>
            </Section>
          )}
        </div>
      </div>

      {itemSet && (
        <Section
          title={t('items.detail.itemSet')}
          action={
            <Link
              to={`/item-set/${itemSet.id}`}
              className="text-gold transition-colors duration-150 hover:text-gold-bright"
            >
              {t('items.detail.itemSetView')}
            </Link>
          }
        >
          <p className="flex flex-wrap items-baseline gap-3 text-sm">
            <DictLink
              type="item_set"
              id={itemSet.id}
              nameZh={itemSet.nameZh}
              nameEn={itemSet.nameEn}
            />
            <span className="text-xs text-ink-muted">
              {t('dicts.itemSets.pieceCount', { count: itemSet.pieceCount })}
            </span>
          </p>
          {itemSet.bonuses.length > 0 && (
            <div className="mt-3">
              <SubHead>{t('items.detail.itemSetBonuses')}</SubHead>
              <ItemSetBonusList bonuses={itemSet.bonuses} />
            </div>
          )}
        </Section>
      )}

      <Section
        title={t('items.detail.sources')}
        count={
          sources && t('items.detail.sourcesTotal', { count: sources.total.toLocaleString(locale) })
        }
      >
        {sourcesPending && (
          <p className="text-sm text-ink-soft">{t('items.detail.sourcesLoading')}</p>
        )}
        {sources && sources.items.length === 0 && (
          <p className="text-sm text-ink-muted">{t('items.detail.sourcesEmpty')}</p>
        )}
        {sources && sources.items.length > 0 && (
          <>
            <DataTable
              wrapperClassName="rounded-md shadow-none"
              columns={[
                { label: t('items.detail.sourcesCol.name') },
                { label: t('items.detail.sourcesCol.type') },
                { label: t('items.detail.sourcesCol.level'), align: 'right' },
                { label: t('items.detail.sourcesCol.chance'), align: 'right' },
              ]}
            >
              {sources.items.map((src) => (
                <tr
                  key={`${src.sourceType}:${src.refType}:${src.refId}:${src.difficultyTag}`}
                  className={TR_CLASS}
                >
                  <td className={TD_NAME_CLASS}>
                    <SourceRef src={src} />
                    <span className="ml-2 font-mono text-xs text-ink-muted">#{src.refId}</span>
                  </td>
                  <td className={TD_CLASS}>
                    {SOURCE_LABEL_KEYS[src.sourceType]
                      ? t(SOURCE_LABEL_KEYS[src.sourceType] as MessageKey)
                      : src.sourceType}
                  </td>
                  <td className={`${TD_CLASS} text-right font-mono`}>
                    {src.refLevel > 0 ? src.refLevel : '—'}
                  </td>
                  <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                    {src.dropChance !== null ? formatPercent(src.dropChance) : '—'}
                  </td>
                </tr>
              ))}
            </DataTable>
            {sources.total > SUB_PAGE_SIZE && (
              <Pager page={sources.page} totalPages={sourceTotalPages} onChange={setSourcePage} />
            )}
          </>
        )}
      </Section>

      {vendors && vendors.total > 0 && (
        <Section
          title={t('items.detail.vendors')}
          count={tn('items.detail.vendorsTotal', vendors.total)}
        >
          {vendors.items.length > 0 && (
            <>
              <DataTable
                wrapperClassName="rounded-md shadow-none"
                columns={[
                  { label: t('common.col.vendor') },
                  { label: t('common.col.zone') },
                  { label: t('common.col.price') },
                  { label: t('common.col.stock'), align: 'right' },
                  { label: t('common.col.restock'), align: 'right' },
                ]}
              >
                {vendors.items.map((vendor) => (
                  <tr key={vendor.creatureId} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>
                      <NpcLink
                        id={vendor.creatureId}
                        nameZh={vendor.nameZh}
                        nameEn={vendor.nameEn}
                      />
                      {vendor.subNameZh && (
                        <span className="ml-2 text-xs text-gold">&lt;{vendor.subNameZh}&gt;</span>
                      )}
                    </td>
                    <td className={`${TD_CLASS} text-xs`}>
                      {vendor.zoneId !== null ? (
                        <ZoneLink
                          id={vendor.zoneId}
                          nameZh={vendor.zoneNameZh || `#${vendor.zoneId}`}
                          nameEn={vendor.zoneNameEn}
                        />
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                    <td className={TD_CLASS}>
                      <VendorPrice
                        buyPrice={vendor.buyPrice}
                        honorPoints={vendor.honorPoints}
                        arenaPoints={vendor.arenaPoints}
                        reqArenaRating={vendor.reqArenaRating}
                        reqItems={vendor.reqItems}
                      />
                    </td>
                    <td className={`${TD_CLASS} text-right`}>
                      <VendorStock maxCount={vendor.maxCount} />
                    </td>
                    <td className={`${TD_CLASS} text-right`}>
                      <VendorRestock incrTimeSec={vendor.incrTimeSec} />
                    </td>
                  </tr>
                ))}
              </DataTable>
              {vendors.total > SUB_PAGE_SIZE && (
                <Pager page={vendors.page} totalPages={vendorTotalPages} onChange={setVendorPage} />
              )}
            </>
          )}
        </Section>
      )}

      {containedIn && containedIn.total > 0 && (
        <Section
          title={t('items.detail.containedIn')}
          count={tn('items.detail.containedInTotal', containedIn.total)}
        >
          {containedIn.items.length > 0 && (
            <>
              <DataTable
                wrapperClassName="rounded-md shadow-none"
                columns={[
                  { label: t('common.col.container') },
                  { label: t('common.col.level'), align: 'right' },
                  { label: t('common.col.chance'), align: 'right' },
                  { label: t('common.col.count'), align: 'right' },
                ]}
              >
                {containedIn.items.map((container) => (
                  <tr key={container.itemId} className={TR_CLASS}>
                    <td className={TD_NAME_CLASS}>
                      <ItemLink
                        id={container.itemId}
                        nameZh={container.nameZh}
                        nameEn={container.nameEn}
                        quality={container.quality}
                        icon={container.icon}
                        showIcon
                      />
                    </td>
                    <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                      {container.itemLevel}
                    </td>
                    <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                      {formatPercent(container.dropChance)}
                    </td>
                    <td className={`${TD_CLASS} text-right font-mono`}>
                      {container.minCount === container.maxCount
                        ? container.minCount
                        : `${container.minCount} - ${container.maxCount}`}
                    </td>
                  </tr>
                ))}
              </DataTable>
              {containedIn.total > SUB_PAGE_SIZE && (
                <Pager
                  page={containedIn.page}
                  totalPages={containedTotalPages}
                  onChange={setContainedPage}
                />
              )}
            </>
          )}
        </Section>
      )}

      <ItemQuestsPanel quests={quests} pending={questsPending} />

      {itemSpells && <ItemSpellsSection spells={itemSpells} />}

      {itemRecipes && <ItemRecipesSection recipes={itemRecipes} />}

      {item.detail.disenchantId > 0 && (
        <Section
          title={t('items.detail.disenchant')}
          count={
            item.detail.requiredDisenchantSkill > 0
              ? t('items.detail.disenchantSkill', {
                  skill: item.detail.requiredDisenchantSkill,
                })
              : undefined
          }
        >
          {disenchantPending && (
            <p className="text-sm text-ink-soft">{t('items.detail.disenchantLoading')}</p>
          )}
          {disenchantDrops && disenchantDrops.length === 0 && (
            <p className="text-sm text-ink-muted">{t('items.detail.disenchantEmpty')}</p>
          )}
          {disenchantDrops && disenchantDrops.length > 0 && (
            <DataTable
              wrapperClassName="rounded-md shadow-none"
              columns={[
                { label: t('common.col.item') },
                { label: t('common.col.level'), align: 'right' },
                { label: t('items.detail.col.chance'), align: 'right' },
                { label: t('common.col.count'), align: 'right' },
              ]}
            >
              {disenchantDrops.map((drop) => (
                <tr key={drop.itemId} className={TR_CLASS}>
                  <td className={TD_NAME_CLASS}>
                    <ItemLink
                      id={drop.itemId}
                      nameZh={drop.nameZh}
                      quality={drop.quality}
                      icon={drop.icon}
                      showIcon
                    />
                  </td>
                  <td className={`${TD_CLASS} text-right font-mono text-gold`}>{drop.itemLevel}</td>
                  <td className={`${TD_CLASS} text-right font-mono text-gold`}>
                    {formatPercent(drop.dropChance)}
                  </td>
                  <td className={`${TD_CLASS} text-right font-mono`}>
                    {drop.minCount === drop.maxCount
                      ? drop.minCount
                      : `${drop.minCount} - ${drop.maxCount}`}
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </Section>
      )}

      {sameModel && sameModel.length > 0 && (
        <Section
          title={t('items.detail.sameModel')}
          count={t('items.detail.sameModelTotal', {
            count: sameModel.length.toLocaleString(locale),
          })}
        >
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sameModel.map((other) => (
              <li
                key={other.id}
                className="flex items-center gap-2 rounded-md border border-edge-subtle bg-canvas px-3 py-2 text-sm transition-colors duration-150 hover:border-gold-dim"
              >
                <ItemLink
                  id={other.id}
                  nameZh={other.nameZh}
                  nameEn={other.nameEn}
                  quality={other.quality}
                  icon={other.icon}
                  showIcon
                />
                <span className="ml-auto shrink-0 font-mono text-xs text-ink-soft">
                  {t('items.detail.ilvlShort', { level: other.itemLevel })}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </section>
  );
}
