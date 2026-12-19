import { RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';
import { useLocale } from '../../lib/i18n';
import { Button } from './Button';

export interface FilterPanelProps {
  readonly activeCount?: number;
  readonly onReset: () => void;
  readonly resetLabel: string;
  readonly children: ReactNode;
  readonly className?: string;
}

/** 列表筛选面板：顶栏展示已选条件数与重置，下方为筛选控件区 */
export function FilterPanel({
  activeCount = 0,
  onReset,
  resetLabel,
  children,
  className,
}: FilterPanelProps) {
  const { t } = useLocale();
  return (
    <div
      className={cn(
        'space-y-3 rounded-panel border border-edge bg-panel p-4 shadow-panel',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-ink-muted">
          {activeCount > 0 ? t('common.filtersActive', { count: activeCount }) : null}
        </span>
        <Button variant="ghost" size="sm" onClick={onReset} className="shrink-0">
          <RotateCcw size={13} aria-hidden="true" />
          {resetLabel}
        </Button>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}
