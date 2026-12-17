import { AlertTriangle, ArrowLeft, SearchX } from 'lucide-react';
import { Link } from 'react-router';

import { type MessageKey, useLocale } from '../../lib/i18n';
import { SkeletonDetail } from './Skeleton';

export type DetailStatusKind = 'invalid' | 'notFound' | 'error';

/** 详情页通用的无效 ID / 未找到 / 加载失败三种出口 */
export function DetailStatus({
  variant,
  id,
  listTo,
  backLabelKey,
  invalidKey,
  notFoundKey,
  loadFailedKey,
}: {
  readonly variant: DetailStatusKind;
  readonly id: number;
  readonly listTo: string;
  readonly backLabelKey: MessageKey;
  readonly invalidKey: MessageKey;
  readonly notFoundKey: MessageKey;
  readonly loadFailedKey: MessageKey;
}) {
  const { t } = useLocale();
  const message =
    variant === 'invalid'
      ? t(invalidKey)
      : variant === 'notFound'
        ? t(notFoundKey, { id })
        : t(loadFailedKey);
  const Icon = variant === 'error' ? AlertTriangle : SearchX;
  return (
    <section className="flex flex-col items-center gap-4 rounded-panel border border-edge bg-panel px-6 py-14 text-center shadow-panel">
      <span
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-full border border-danger-edge bg-danger-bg text-danger"
      >
        <Icon size={22} />
      </span>
      <p className="text-sm text-danger">{message}</p>
      <Link
        to={listTo}
        className="inline-flex items-center gap-1.5 rounded-md border border-gold/50 bg-gold/10 px-3 py-1.5 text-sm text-gold transition-colors duration-150 hover:border-gold hover:bg-gold/20"
      >
        <ArrowLeft size={14} aria-hidden="true" />
        {t(backLabelKey)}
      </Link>
    </section>
  );
}

/** 详情页加载骨架：保留 sr-only 加载文案供读屏与测试查询 */
export function DetailLoading({ loadingKey }: { readonly loadingKey: MessageKey }) {
  const { t } = useLocale();
  return (
    <div className="space-y-4">
      <span className="sr-only">{t(loadingKey)}</span>
      <SkeletonDetail />
    </div>
  );
}
