import { formatDuration, formatMoney, type ExtendedCost } from '@acore-wowdb/shared';
import { type ReactNode } from 'react';

import { LIST_SEPARATOR, useLocale } from '../lib/i18n';
import { ItemLink } from './tooltip/ItemLink';

function joinNodes(nodes: readonly ReactNode[], separator: string): ReactNode[] {
  return nodes.flatMap((node, idx) => (idx === 0 ? [node] : [separator, node]));
}

/** 商人售价单元格：金币 + 扩展代价（荣誉 / 竞技场 / 评级 / 兑换物品），全 0 显示「—」 */
export function VendorPrice({
  buyPrice,
  honorPoints = 0,
  arenaPoints = 0,
  reqArenaRating = 0,
  reqItems = [],
}: {
  readonly buyPrice: number;
  readonly honorPoints?: number;
  readonly arenaPoints?: number;
  readonly reqArenaRating?: number;
  readonly reqItems?: ExtendedCost['reqItems'];
}) {
  const { locale, t } = useLocale();
  const parts: ReactNode[] = [];
  if (buyPrice > 0) {
    parts.push(
      <span key="gold" className="font-mono text-[#ffd100]">
        {formatMoney(buyPrice, locale)}
      </span>,
    );
  }
  if (honorPoints > 0) {
    parts.push(<span key="honor">{t('common.vendor.honor', { count: honorPoints })}</span>);
  }
  if (arenaPoints > 0) {
    parts.push(<span key="arena">{t('common.vendor.arena', { count: arenaPoints })}</span>);
  }
  if (reqArenaRating > 0) {
    parts.push(<span key="rating">{t('common.vendor.rating', { rating: reqArenaRating })}</span>);
  }
  for (const req of reqItems) {
    // 契约只带物品 ID，名称靠悬浮 Tooltip 补齐
    parts.push(
      <span key={req.itemId} className="inline-flex items-center gap-1">
        <span className="font-mono text-[#a39f93]">×{req.count}</span>
        <ItemLink id={req.itemId} nameZh={`#${req.itemId}`} quality={-1} />
      </span>,
    );
  }
  if (parts.length === 0) return <>—</>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-[#a39f93]">
      {joinNodes(parts, LIST_SEPARATOR[locale])}
    </span>
  );
}

/** 库存单元格：0 表示无限 */
export function VendorStock({ maxCount }: { readonly maxCount: number }) {
  const { t } = useLocale();
  return (
    <span className="font-mono text-[#a39f93]">
      {maxCount === 0 ? t('common.vendor.unlimited') : maxCount}
    </span>
  );
}

/** 补货周期单元格：0 表示即时（无限库存） */
export function VendorRestock({ incrTimeSec }: { readonly incrTimeSec: number }) {
  const { locale } = useLocale();
  const text = incrTimeSec > 0 ? formatDuration(incrTimeSec * 1000, locale) : '—';
  return <span className="text-[#a39f93]">{text}</span>;
}
