import type { ReactNode } from 'react';

import { cn } from '../../lib/cn';
import { Breadcrumbs, type Crumb } from './Breadcrumbs';

export interface PageHeaderProps {
  readonly breadcrumbs?: readonly Crumb[];
  readonly breadcrumbLabel?: string;
  /** 图标框（品质 / 学派 / 精英色 glow 由调用方传入） */
  readonly icon?: ReactNode;
  readonly title: ReactNode;
  readonly subtitle?: ReactNode;
  /** 元信息 Badge 行 */
  readonly meta?: ReactNode;
  readonly actions?: ReactNode;
  readonly className?: string;
}

/** 详情页统一标题区：面包屑 + 图标框 + display 标题 + 副名 + Badge + 操作 */
export function PageHeader({
  breadcrumbs,
  breadcrumbLabel,
  icon,
  title,
  subtitle,
  meta,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('space-y-3', className)}>
      {breadcrumbs !== undefined && breadcrumbs.length > 0 && (
        <Breadcrumbs items={breadcrumbs} label={breadcrumbLabel} />
      )}
      <div className="flex flex-wrap items-start gap-4">
        {icon}
        <div className="min-w-0 flex-1 space-y-1.5">
          <h1 className="font-display text-2xl font-bold leading-tight text-gold sm:text-3xl">
            {title}
          </h1>
          {subtitle !== undefined && subtitle !== '' && (
            <p className="text-sm text-ink-soft">{subtitle}</p>
          )}
          {meta !== undefined && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">{meta}</div>
          )}
        </div>
        {actions !== undefined && <div className="ml-auto self-start">{actions}</div>}
      </div>
    </header>
  );
}
