import {
  CU_FLAGS,
  QUALITY_NAMES_ZH,
  formatMoney,
  formatPercent,
  getBondingNameZh,
  getInventoryTypeNameZh,
  getItemClassNameZh,
  getItemSubTextZh,
  getStatTypeNameZh,
  type ItemQuality,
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
import { qualityColor } from '../../../lib/quality';
import { usePageTitle } from '../../../lib/use-page-title';
import { useItemDetail, useItemDisenchantDrops, useItemSources, useSameModelItems } from '../hooks';

const SOURCE_PAGE_SIZE = 20;

const SOURCE_TYPE_LABELS: Readonly<Record<string, string>> = {
  drop: '生物掉落',
  vendor: '商人出售',
  quest: '任务奖励',
  craft: '专业制造',
  achievement: '成就奖励',
  container: '容器开启',
};

export function ItemDetailPage() {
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
  usePageTitle(item ? `${item.nameZh} - 物品` : '物品');

  if (id <= 0) {
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">无效的物品 ID。</p>
        <Link to="/items" className="text-sm text-[#ffd100] hover:underline">
          ← 返回物品列表
        </Link>
      </section>
    );
  }

  if (isPending) {
    return <p className="py-6 text-sm text-[#a39f93]">正在加载物品详情…</p>;
  }

  if (isError || !item) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <section className="space-y-3">
        <p className="text-sm text-[#ff8a8a]">
          {isNotFound ? `未找到物品 #${id}。` : '加载物品详情失败，请稍后重试。'}
        </p>
        <Link to="/items" className="text-sm text-[#ffd100] hover:underline">
          ← 返回物品列表
        </Link>
      </section>
    );
  }

  const qualityLabel = QUALITY_NAMES_ZH[item.quality as ItemQuality] ?? String(item.quality);
  const subText =
    getItemSubTextZh(item.itemClass, item.itemSubclass, item.inventoryType) ||
    getItemClassNameZh(item.itemClass);
  const slotName = getInventoryTypeNameZh(item.inventoryType);
  const bondingName = getBondingNameZh(item.bonding);
  const isUnavailable = (item.cuFlags & CU_FLAGS.UNAVAILABLE) !== 0;
  const isExcluded = (item.cuFlags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0;

  const facts: readonly (readonly [string, string])[] = [
    ['物品 ID', `#${item.id}`],
    ['品质', qualityLabel],
    ['物品等级', String(item.itemLevel)],
    ['需求等级', item.requiredLevel > 0 ? String(item.requiredLevel) : '无'],
    ['分类', subText || '—'],
    ...(slotName ? ([['装备槽位', slotName]] as const) : []),
    ...(bondingName ? ([['绑定方式', bondingName]] as const) : []),
    ...(item.armor > 0 ? ([['护甲', `${item.armor}`]] as const) : []),
    ...(item.dps !== null ? ([['每秒伤害', item.dps.toFixed(2)]] as const) : []),
    ...(item.delay > 0 ? ([['攻击速度', `${(item.delay / 1000).toFixed(2)} 秒`]] as const) : []),
    ...(item.detail.maxDurability > 0
      ? ([['最大耐久', String(item.detail.maxDurability)]] as const)
      : []),
    ...(item.detail.stackable > 1 ? ([['最大堆叠', String(item.detail.stackable)]] as const) : []),
    ...(item.detail.sellPrice > 0
      ? ([['出售价格', formatMoney(item.detail.sellPrice)]] as const)
      : []),
    ...(item.detail.buyPrice > 0
      ? ([['购买价格', formatMoney(item.detail.buyPrice)]] as const)
      : []),
    ...(item.itemSetId !== null ? ([['所属套装', `#${item.itemSetId}`]] as const) : []),
  ];

  const sourceTotalPages = sources ? Math.max(1, Math.ceil(sources.total / sources.pageSize)) : 1;

  return (
    <section className="space-y-6">
      <div className="text-xs text-[#a39f93]">
        <Link to="/items" className="hover:text-[#ffd100]">
          物品数据库
        </Link>
        <span className="mx-2">/</span>
        <span>#{item.id}</span>
      </div>

      <header className="flex flex-wrap items-start gap-4">
        <ItemIcon icon={item.icon} name={item.nameZh} quality={item.quality} size="lg" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1
              className="text-2xl font-bold leading-tight"
              style={{ color: qualityColor(item.quality) }}
            >
              {item.nameZh}
            </h1>
            {isUnavailable && (
              <span className="rounded border border-[#664d1f] bg-[#2a2110] px-2 py-0.5 text-xs text-[#ffd100]">
                无掉落来源 / 可能绝版
              </span>
            )}
            {isExcluded && (
              <span className="rounded border border-[#4a4d55] bg-[#1e2127] px-2 py-0.5 text-xs text-[#a39f93]">
                占位或内部项
              </span>
            )}
          </div>
          {item.nameEn && <p className="text-sm text-[#a39f93]">{item.nameEn}</p>}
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
            游戏内浮窗预览
          </h2>
          {tooltip ? (
            <TooltipCard payload={tooltip} />
          ) : (
            <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4 text-xs text-[#7d7a70]">
              加载浮窗信息中…
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
            <h2 className="mb-3 text-sm font-bold text-[#ffd100]">基础信息</h2>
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
              <h2 className="mb-3 text-sm font-bold text-[#ffd100]">属性明细</h2>
              <div className="flex flex-wrap gap-2">
                {item.detail.statList.map((stat, idx) => (
                  <span
                    key={`${stat.type}-${idx}`}
                    className="rounded border border-[#2a2d33] bg-[#0b0d10] px-2.5 py-1 text-xs text-[#1eff00]"
                  >
                    {stat.value >= 0 ? `+${stat.value}` : stat.value}{' '}
                    {getStatTypeNameZh(stat.type) || `属性 #${stat.type}`}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[#ffd100]">获取来源（掉落）</h2>
          {sources && <span className="text-xs text-[#a39f93]">共 {sources.total} 条来源记录</span>}
        </div>

        {sourcesPending && <p className="text-sm text-[#a39f93]">正在加载来源…</p>}

        {sources && sources.items.length === 0 && (
          <p className="text-sm text-[#7d7a70]">
            暂无生物掉落记录（当前阶段仅同步生物掉落，商人/任务/制造来源将在后续迭代接入）。
          </p>
        )}

        {sources && sources.items.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                    <th className="py-2 pr-3">来源名称</th>
                    <th className="py-2 pr-3">类型</th>
                    <th className="py-2 pr-3 text-right">等级</th>
                    <th className="py-2 text-right">掉率</th>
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
                            nameZh={src.refNameZh || src.refNameEn || `creature #${src.refId}`}
                          />
                        ) : (
                          <span className="text-[#e6e1d3]">
                            {src.refNameZh || src.refNameEn || `${src.refType} #${src.refId}`}
                          </span>
                        )}
                        <span className="ml-2 font-mono text-xs text-[#7d7a70]">#{src.refId}</span>
                      </td>
                      <td className="py-2 pr-3 text-[#a39f93]">
                        {SOURCE_TYPE_LABELS[src.sourceType] ?? src.sourceType}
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
                  上一页
                </button>
                <span className="text-[#a39f93]">
                  第 {sources.page} / {sourceTotalPages} 页
                </span>
                <button
                  type="button"
                  disabled={sourcePage >= sourceTotalPages}
                  onClick={() => setSourcePage((p) => Math.min(sourceTotalPages, p + 1))}
                  className="cursor-pointer rounded border border-[#2a2d33] px-2.5 py-1 hover:border-[#ffd100] disabled:opacity-40"
                >
                  下一页
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {item.detail.disenchantId > 0 && (
        <div className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-[#ffd100]">分解产物</h2>
            {item.detail.requiredDisenchantSkill > 0 && (
              <span className="text-xs text-[#a39f93]">
                需分解技能 {item.detail.requiredDisenchantSkill}
              </span>
            )}
          </div>

          {disenchantPending && <p className="text-sm text-[#a39f93]">正在加载分解产物…</p>}
          {disenchantDrops && disenchantDrops.length === 0 && (
            <p className="text-sm text-[#7d7a70]">暂无分解产物记录。</p>
          )}
          {disenchantDrops && disenchantDrops.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#2a2d33] text-left text-xs text-[#a39f93]">
                    <th className="py-2 pr-3">物品</th>
                    <th className="py-2 pr-3 text-right">等级</th>
                    <th className="py-2 pr-3 text-right">几率</th>
                    <th className="py-2 text-right">数量</th>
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
            <h2 className="text-sm font-bold text-[#ffd100]">同模型外观</h2>
            <span className="text-xs text-[#a39f93]">共 {sameModel.length} 件</span>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sameModel.map((other) => (
              <li key={other.id} className="flex items-center gap-2 text-sm">
                <ItemLink
                  id={other.id}
                  nameZh={other.nameZh}
                  quality={other.quality}
                  icon={other.icon}
                  showIcon
                />
                <span className="ml-auto shrink-0 font-mono text-xs text-[#a39f93]">
                  装等 {other.itemLevel}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
