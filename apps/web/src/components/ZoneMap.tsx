import { useState } from 'react';

import { cn } from '../lib/cn';
import { env } from '../lib/env';
import { type MessageKey, useLocale } from '../lib/i18n';
import { Button } from './ui/Button';
import { Skeleton } from './ui/Skeleton';

export type MapPinTone = 'npc' | 'boss' | 'object' | 'quest' | 'entrance';

export interface MapPin {
  /** 相对区域地图的横向百分比（0 = 左 / 西） */
  readonly xPct: number;
  /** 相对区域地图的纵向百分比（0 = 上 / 北） */
  readonly yPct: number;
  /** 仅在该楼层显示；0 或缺省表示各楼层共用 */
  readonly floor?: number;
  readonly label: string;
  readonly tone?: MapPinTone;
}

const TONE_COLOR: Readonly<Record<MapPinTone, string>> = {
  npc: 'var(--color-gold)',
  boss: 'var(--color-danger)',
  object: 'var(--color-success)',
  quest: 'var(--color-gold-bright)',
  entrance: 'var(--color-ink-soft)',
};

const TONE_LEGEND_KEYS: Readonly<Record<MapPinTone, MessageKey>> = {
  npc: 'map.legend.npc',
  boss: 'map.legend.boss',
  object: 'map.legend.object',
  quest: 'map.legend.quest',
  entrance: 'map.legend.entrance',
};

function clampPct(value: number): number {
  return Math.min(100, Math.max(0, value));
}

/**
 * 魔兽风格标记点：同色系 radial-gradient（左上高光 → 基色 → 暗边）+ 1px 深色描边与投影，
 * 颜色只取主题 token（经 color-mix 调明暗，不写死 hex）。
 */
function MapPinDot({
  tone,
  className,
}: {
  readonly tone: MapPinTone;
  readonly className?: string;
}) {
  const color = TONE_COLOR[tone];
  return (
    <span
      aria-hidden="true"
      className={cn('block size-2.5 rounded-full', className)}
      style={{
        background: `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${color} 45%, white) 0%, ${color} 50%, color-mix(in srgb, ${color} 55%, black) 100%)`,
        boxShadow:
          '0 0 0 1px color-mix(in srgb, var(--color-canvas) 80%, black), 0 1px 3px color-mix(in srgb, var(--color-canvas) 60%, transparent)',
      }}
    />
  );
}

/**
 * 区域地图：按 zoneId（多层带楼层）加载 COS 地图贴图并用百分比坐标定位标记。
 * 资产域未配置（单测）降级为地图路径文本；贴图缺失（部分经典副本）展示「暂无地图」，任何情况都不回退到世界坐标。
 */
export function ZoneMap({
  zoneId,
  floorCount = 0,
  pins = [],
  selectedPin = null,
  onSelectPin,
  className,
}: {
  readonly zoneId: number;
  readonly floorCount?: number;
  readonly pins?: readonly MapPin[];
  readonly selectedPin?: number | null;
  readonly onSelectPin?: (index: number) => void;
  readonly className?: string;
}) {
  const { t } = useLocale();
  const [floor, setFloor] = useState(1);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const layers = Math.max(1, floorCount);
  const activeFloor = Math.min(floor, layers);
  const file = layers > 1 ? `${zoneId}-${activeFloor}` : String(zoneId);
  const path = `maps/${file}.png`;
  const degraded = env.assetBaseUrl === '';
  const src = degraded ? path : `${env.assetBaseUrl.replace(/\/+$/, '')}/${path}`;
  const failed = !degraded && failedSrc === src;
  const loading = !degraded && !failed && loadedSrc !== src;
  const visiblePins = pins
    .map((pin, index) => ({ pin, index }))
    .filter(({ pin }) => (pin.floor ?? 0) === 0 || pin.floor === activeFloor);
  const legendTones = [...new Set(visiblePins.map(({ pin }) => pin.tone ?? 'npc'))];

  return (
    <div className={cn('space-y-2', className)}>
      {layers > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-ink-muted">{t('map.floorLabel')}</span>
          {Array.from({ length: layers }, (_, idx) => idx + 1).map((value) => (
            <Button
              key={value}
              variant="secondary"
              aria-pressed={value === activeFloor}
              onClick={() => setFloor(value)}
            >
              {t('map.floor', { floor: value })}
            </Button>
          ))}
        </div>
      )}
      {degraded ? (
        <p className="text-xs text-ink-muted">{t('map.degraded', { path })}</p>
      ) : failed ? (
        <div className="flex aspect-[4/3] w-full items-center justify-center rounded-md border border-edge-subtle bg-canvas text-sm text-ink-muted">
          {t('map.noMap')}
        </div>
      ) : (
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-edge-subtle bg-canvas">
          {loading && (
            <>
              <Skeleton className="absolute inset-0 rounded-none" />
              <p role="status" className="sr-only">
                {t('map.loading')}
              </p>
            </>
          )}
          <img
            src={src}
            alt={t('map.title')}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
            onLoad={() => setLoadedSrc(src)}
            onError={() => setFailedSrc(src)}
          />
          {visiblePins.map(({ pin, index }) => {
            const tone = pin.tone ?? 'npc';
            const selected = selectedPin === index;
            return (
              <button
                key={`${index}-${pin.label}`}
                type="button"
                aria-label={pin.label}
                aria-pressed={selected}
                onClick={() => onSelectPin?.(index)}
                style={{ left: `${clampPct(pin.xPct)}%`, top: `${clampPct(pin.yPct)}%` }}
                className={cn(
                  'group absolute flex size-4 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full focus-visible:ring-2 focus-visible:ring-gold/70 focus-visible:outline-none',
                  selected ? 'z-20' : 'z-10',
                )}
              >
                {selected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-gold/80 shadow-[0_0_6px_var(--color-gold)]"
                  />
                )}
                <MapPinDot
                  tone={tone}
                  className={cn(
                    'transition-transform duration-150',
                    selected ? 'scale-110' : 'group-hover:scale-110',
                  )}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    'pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 rounded border border-edge-subtle bg-panel-raised px-1.5 py-0.5 text-[11px] whitespace-nowrap text-ink shadow-pop transition-opacity duration-150',
                    selected
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
                  )}
                >
                  {pin.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {legendTones.length > 0 && !degraded && !failed && (
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
          {legendTones.map((tone) => (
            <li key={tone} className="flex items-center gap-1.5">
              <MapPinDot tone={tone} />
              {t(TONE_LEGEND_KEYS[tone])}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
