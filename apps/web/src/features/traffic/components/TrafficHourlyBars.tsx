import type { HourlyPoint } from '../model';
import { useLocale } from '../../../lib/i18n';
import { cn } from '../../../lib/cn';

/** 每小时页面访问柱状图（纯 Tailwind 金色单柱）；计数中的小时半透明并标虚线框 */
export function TrafficHourlyBars({ points }: { readonly points: readonly HourlyPoint[] }) {
  const { t, locale } = useLocale();
  const max = Math.max(1, ...points.map((point) => point.pv));
  const step = points.length <= 24 ? 4 : points.length <= 72 ? 12 : 24;

  return (
    <div>
      <div className="flex h-32 items-end gap-px" role="img" aria-label={t('traffic.hourly.title')}>
        {points.map((point) => {
          const height = (point.pv / max) * 100;
          const title = [
            point.label,
            `${t('traffic.col.pv')} ${point.pv.toLocaleString(locale)}`,
            point.partial ? t('traffic.hourly.partial') : null,
          ]
            .filter((part) => part !== null)
            .join(' · ');
          return (
            <div
              key={point.hour}
              title={title}
              className={cn(
                // h-full 让子块的百分比高度有参照；末桶（计数中）半透明 + 虚线框
                'flex h-full min-w-0 flex-1 flex-col justify-end',
                point.partial && 'border border-dashed border-ink-muted/40 opacity-60',
              )}
            >
              {point.pv > 0 && (
                <div
                  className="bg-gradient-to-t from-gold/45 to-gold"
                  style={{ height: `${height}%` }}
                />
              )}
            </div>
          );
        })}
      </div>
      {/* 横轴标签按柱位绝对定位（每根柱只有十几像素，放在柱内会被截断） */}
      <div className="relative mt-1 h-4 text-[10px] text-ink-muted" aria-hidden="true">
        {points.map((point, index) =>
          index % step === 0 ? (
            <span
              key={point.hour}
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${((index + 0.5) / points.length) * 100}%` }}
            >
              {point.label}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
