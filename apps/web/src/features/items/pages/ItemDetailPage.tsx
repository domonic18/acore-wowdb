import {
  CU_FLAGS,
  formatMoney,
  formatPercent,
  getBondingName,
  getInventoryTypeName,
  getItemClassName,
  getItemSubText,
  getQualityName,
  getStatTypeName,
  type SourceType,
} from '@acore-wowdb/shared';
import { useState } from 'react';
import { Link, useParams } from 'react-router';

import { EntityLinks } from '../../../components/EntityLinks';
import { ItemIcon } from '../../../components/ItemIcon';
import { ItemLink } from '../../../components/tooltip/ItemLink';
import { useTooltip } from '../../../components/tooltip/hooks';
import { NpcLink } from '../../../components/tooltip/NpcLink';
import { TooltipCard } from '../../../components/tooltip/TooltipCard';
import { ApiError } from '../../../lib/api';
import { type MessageKey, useEntityName, useLocale } from '../../../lib/i18n';
import { qualityColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useItemDetail, useItemDisenchantDrops, useItemSources, useSameModelItems } from '../hooks';

const SOURCE_PAGE_SIZE = 20;

/** 物品来源目前只落掉落一类；其余 source_type 随对应管道上线时补文案 */
const SOURCE_LABEL_KEYS: Readonly<Partial<Record<SourceType, MessageKey>>> = {
  drop: 'items.source.drop',
  vendor: 'items.source.vendor',
  quest: 'items.source.quest',
  craft: 'items.source.craft',
  achievement: 'items.source.achievement',
  container: 'items.source.container',
};

export function ItemDetailPage() {
  const { locale, t } = useLocale();
  const { id: rawId } = useParams();
  const id = rawId && /^[1-9]\d*$/.test(rawId) ? Number(rawId) : 0;
  const [sourcePage, setSourcePage] = useState(1);

  const { data: item, isPending, isError, error } = useItemDetail(id);
  const { data: tooltip } = useTooltip('item', id, id > 0);
  const { data: sources, isPending: sourcesPending } = useItemSources(
    id,
    sourcePage,
    SOURCE_PAGE_SIZE,
  );
  const { data: sameModel } = useSameModelItems(id, item?.displayId ?? 0);
  const { data: disenchantDrops, isPending: disenchantPending } = useItemDisenchantDrops(
    id,
    item?.detail.disenchantId ?? 0,
  );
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

  const facts: readonly (readonly [string, string])[] = [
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
    ...(item.itemSetId !== null
      ? ([[t('items.detail.fact.itemSet'), `#${item.itemSetId}`]] as const)
      : []),
  ];

  const sourceTotalPages = sources ? Math.max(1, Math.ceil(sources.total / sources.pageSize)) : 1;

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

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">{t('items.detail.sources')}</h2>
          {sources && (
            <span className="text-xs text-[#a39f93]">
              {t('items.detail.sourcesTotal', { count: sources.total.toLocaleString(locale) })}
            </span>
          )}
        </div>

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
                        {src.refType === 'creature' ? (
                          <NpcLink
                            id={src.refId}
                            nameZh={
                              src.refNameZh || src.refNameEn || `${src.refType} #${src.refId}`
                            }
                            nameEn={src.refNameZh ? src.refNameEn : ''}
                          />
                        ) : (
                          <span className="text-[#e6e1d3]">
                            {src.refNameZh || src.refNameEn || `${src.refType} #${src.refId}`}
                          </span>
                        )}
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

            {sources.total > SOURCE_PAGE_SIZE && (
              <div className="mt-3 flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={sourcePage <= 1}
                  onClick={() => setSourcePage((p) => Math.max(1, p - 1))}
                  className="cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 hover:border-[#ffd100] disabled:opacity-40"
                >
                  {t('common.prevPage')}
                </button>
                <span className="text-[#a39f93]">
                  {t('common.pageStatus', { page: sources.page, pages: sourceTotalPages })}
                </span>
                <button
                  type="button"
                  disabled={sourcePage >= sourceTotalPages}
                  onClick={() => setSourcePage((p) => Math.min(sourceTotalPages, p + 1))}
                  className="cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 hover:border-[#ffd100] disabled:opacity-40"
                >
                  {t('common.nextPage')}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {item.detail.disenchantId > 0 && (
        <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-[#ffd100]">{t('items.detail.disenchant')}</h2>
            {item.detail.requiredDisenchantSkill > 0 && (
              <span className="text-xs text-[#a39f93]">
                {t('items.detail.disenchantSkill', { skill: item.detail.requiredDisenchantSkill })}
              </span>
            )}
          </div>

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
                    <th className="py-2 pr-3">{t('items.detail.col.item')}</th>
                    <th className="py-2 pr-3 text-right">{t('items.detail.col.level')}</th>
                    <th className="py-2 pr-3 text-right">{t('items.detail.col.chance')}</th>
                    <th className="py-2 text-right">{t('items.detail.col.count')}</th>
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
        <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-[#ffd100]">{t('items.detail.sameModel')}</h2>
            <span className="text-xs text-[#a39f93]">
              {t('items.detail.sameModelTotal', { count: sameModel.length.toLocaleString(locale) })}
            </span>
          </div>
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
