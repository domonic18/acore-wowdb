import { GitCompareArrows, Trash2, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router';

import {
  clearCompare,
  COMPARE_MAX_ITEMS,
  removeCompareItem,
  useCompareItems,
  type CompareItem,
} from '../lib/compare';
import { useEntityName, useLocale } from '../lib/i18n';
import { ItemIcon } from './ItemIcon';
import { Button, IconButton, buttonClass } from './ui/Button';

function TrayItem({ item }: { readonly item: CompareItem }) {
  const { t } = useLocale();
  const name = useEntityName(item.nameZh, item.nameEn);

  return (
    <li className="flex shrink-0 items-center gap-1.5 rounded-md border border-edge-subtle bg-canvas px-1.5 py-1">
      <ItemIcon icon={item.icon} name={name.primary} quality={item.quality} size="sm" />
      <span className="max-w-[9rem] truncate text-xs text-ink" title={name.primary}>
        {name.primary}
      </span>
      <IconButton
        aria-label={t('compare.removeItem', { name: name.primary })}
        onClick={() => removeCompareItem(item.id)}
      >
        <X size={12} aria-hidden="true" />
      </IconButton>
    </li>
  );
}

/** 底部常驻对比栏：有已选物品时出现（?embed=1 时由 AppShell 不挂载），跳转 /compare?ids=… */
export function CompareTray() {
  const { t } = useLocale();
  const items = useCompareItems();
  const navigate = useNavigate();
  const location = useLocation();
  if (items.length === 0) return null;
  const ids = items.map((item) => item.id).join(',');

  function clear() {
    clearCompare();
    // 对比页的 URL ids 是数据源，清空后需同步去掉查询串回到空态
    if (location.pathname === '/compare') navigate('/compare', { replace: true });
  }

  return (
    <div
      role="region"
      aria-label={t('compare.trayLabel')}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-edge bg-panel/95 shadow-pop backdrop-blur-md"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2.5 sm:flex-nowrap sm:gap-3 sm:px-6">
        <span className="shrink-0 text-xs font-semibold text-gold">
          {t('compare.trayTitle', { count: items.length, max: COMPARE_MAX_ITEMS })}
        </span>
        <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:flex-nowrap sm:overflow-x-auto">
          {items.map((item) => (
            <TrayItem key={item.id} item={item} />
          ))}
        </ul>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={clear}>
            <Trash2 size={12} aria-hidden="true" />
            {t('compare.clearAll')}
          </Button>
          <Link to={`/compare?ids=${ids}`} className={buttonClass('primary', 'sm')}>
            <GitCompareArrows size={12} aria-hidden="true" />
            {t('compare.start')}
          </Link>
        </div>
      </div>
    </div>
  );
}
