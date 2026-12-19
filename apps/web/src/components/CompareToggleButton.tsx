import { GitCompareArrows } from 'lucide-react';

import {
  compareAddStatus,
  COMPARE_MAX_ITEMS,
  toggleCompareItem,
  useCompareItems,
  type CompareItem,
} from '../lib/compare';
import { useEntityName, useLocale } from '../lib/i18n';
import { Button } from './ui/Button';

export interface CompareToggleButtonProps {
  readonly item: CompareItem;
  readonly className?: string;
}

/** 物品列表 / 详情页的「对比」开关：加入后底部对比栏出现，不同槽位会自动开启新一轮对比 */
export function CompareToggleButton({ item, className }: CompareToggleButtonProps) {
  const { t } = useLocale();
  const items = useCompareItems();
  const name = useEntityName(item.nameZh, item.nameEn);
  const selected = items.some((existing) => existing.id === item.id);
  const full = !selected && compareAddStatus(items, item) === 'full';

  return (
    <Button
      variant="secondary"
      size="sm"
      className={className}
      aria-pressed={selected}
      aria-label={t('compare.toggleItem', { name: name.primary })}
      disabled={full}
      title={full ? t('compare.full', { max: COMPARE_MAX_ITEMS }) : undefined}
      onClick={() => toggleCompareItem(item)}
    >
      <GitCompareArrows size={12} aria-hidden="true" />
      {t('compare.toggle')}
    </Button>
  );
}
