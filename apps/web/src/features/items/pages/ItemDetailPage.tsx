import {
  CU_FLAGS,
  entityDetailPath,
  formatMoney,
  getAllowableRaceLabels,
  getBondingName,
  getInventoryTypeName,
  getItemClassName,
  getItemSubText,
  getQualityName,
  getStatTypeName,
  PAGINATION,
} from '@acore-wowdb/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { ClassIconRow } from '../../../components/ClassIcons';
import { CompareToggleButton } from '../../../components/CompareToggleButton';
import { DictLink } from '../../../components/DictLink';
import { DropsTable } from '../../../components/DropsTable';
import { EntityLinks } from '../../../components/EntityLinks';
import { EntityModelPanel } from '../../../components/EntityModelPanel';
import { EntityPreviewsPanel } from '../../../components/EntityPreviewsPanel';
import { ItemQuestsPanel } from '../../../components/EntityQuests';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemSetBonusList } from '../../../components/ItemSetBonusList';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { TooltipPreviewSection } from '../../../components/tooltip/TooltipPreviewSection';
import { Badge } from '../../../components/ui/Badge';
import { FactGrid, SubHead, factsOf, type Fact } from '../../../components/ui/Detail';
import { DetailLoading, DetailStatus } from '../../../components/ui/DetailStatus';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Section } from '../../../components/ui/Section';
import { ApiError } from '../../../lib/api';
import { classIdsOfMask } from '../../../lib/class-icons';
import { LIST_SEPARATOR, useEntityName, useLocale } from '../../../lib/i18n';
import { totalPages } from '../../../lib/pagination';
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
import { ItemContainedInSection } from '../components/ItemContainedInSection';
import { ItemRecipesSection } from '../components/ItemRecipesSection';
import { ItemSourcesSection } from '../components/ItemSourcesSection';
import { ItemSpellsSection } from '../components/ItemSpellsSection';
import { ItemVendorsSection } from '../components/ItemVendorsSection';

export function ItemDetailPage() {
  const { locale, t } = useLocale();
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
    PAGINATION.defaultPageSize,
  );
  const { data: sameModel } = useSameModelItems(id, item?.displayId ?? 0);
  const { data: disenchantDrops, isPending: disenchantPending } = useItemDisenchantDrops(
    id,
    item?.detail.disenchantId ?? 0,
  );
  const { data: vendors } = useItemVendors(id, vendorPage, PAGINATION.defaultPageSize);
  const { data: containedIn } = useItemContainedIn(id, containedPage, PAGINATION.defaultPageSize);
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
  const isServerDisabled = (item.cuFlags & CU_FLAGS.SERVER_DISABLED) !== 0;
  // 弃用物同时带排除位；已打「已禁用」时不再重复显示占位徽章
  const isExcluded = !isServerDisabled && (item.cuFlags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0;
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

  const sourceTotalPages = sources ? totalPages(sources.total, sources.pageSize) : 1;
  const vendorTotalPages = vendors ? totalPages(vendors.total, vendors.pageSize) : 1;
  const containedTotalPages = containedIn ? totalPages(containedIn.total, containedIn.pageSize) : 1;

  return (
    <section className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: t('items.dbTitle'), to: '/items' }, { label: `#${item.id}` }]}
        icon={<ItemIcon icon={item.icon} name={name.primary} quality={item.quality} size="lg" />}
        title={<span style={{ color: qualityColor(item.quality) }}>{name.primary}</span>}
        subtitle={name.secondary}
        meta={
          <>
            {isServerDisabled && <Badge tone="danger">{t('items.detail.serverDisabled')}</Badge>}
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
        <TooltipPreviewSection
          titleKey="items.detail.tooltipPreview"
          loadingKey="items.detail.tooltipLoading"
          tooltip={tooltip}
        />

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
              to={entityDetailPath('item_set', itemSet.id)}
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

      <ItemSourcesSection
        sources={sources}
        pending={sourcesPending}
        totalPages={sourceTotalPages}
        onPageChange={setSourcePage}
      />

      <ItemVendorsSection
        vendors={vendors}
        totalPages={vendorTotalPages}
        onPageChange={setVendorPage}
      />

      <ItemContainedInSection
        containedIn={containedIn}
        totalPages={containedTotalPages}
        onPageChange={setContainedPage}
      />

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
            <DropsTable
              drops={disenchantDrops}
              hideLootMode
              chanceLabelKey="items.detail.col.chance"
            />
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
