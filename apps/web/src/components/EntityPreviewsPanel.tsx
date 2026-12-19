import type { EntityPreview } from '@acore-wowdb/shared';
import { ZoomIn } from 'lucide-react';
import { useState } from 'react';

import { env } from '../lib/env';
import { useLocale } from '../lib/i18n';
import { Lightbox, type LightboxImage } from './ui/Lightbox';
import { Section } from './ui/Section';

/** 实体详情页「生态预览图」区：无预览图不渲染；资产前缀为空时降级为图片键文本，不发请求 */
export function EntityPreviewsPanel({
  previews,
}: {
  readonly previews?: readonly EntityPreview[] | null;
}) {
  const { t } = useLocale();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  if (!previews || previews.length === 0) return null;

  const base = env.assetBaseUrl.replace(/\/+$/, '');
  const items: readonly LightboxImage[] = previews.map((preview, idx) => {
    const src = `${base}/previews/${preview.key}`;
    return {
      src,
      alt: preview.label || t('previews.fallbackLabel', { index: idx + 1 }),
      caption: preview.label,
      original: src,
    };
  });

  return (
    <Section title={t('previews.title')} count={t('previews.total', { count: previews.length })}>
      {env.assetBaseUrl === '' ? (
        <p className="text-xs text-ink-muted">
          {t('previews.degraded', { keys: previews.map((preview) => preview.key).join(', ') })}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, idx) => (
            <figure
              key={`${previews[idx]?.key ?? ''}-${idx}`}
              className="group overflow-hidden rounded-md border border-edge-subtle bg-canvas transition-colors duration-150 hover:border-gold-dim"
            >
              <a
                href={item.src}
                target="_blank"
                rel="noreferrer"
                className="relative block overflow-hidden"
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  setLightboxIndex(idx);
                }}
              >
                <img
                  src={item.src}
                  alt={item.alt}
                  loading="lazy"
                  className="aspect-[4/3] h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1.5 bg-black/45 text-xs font-medium text-ink opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                >
                  <ZoomIn size={14} />
                  {t('previews.zoom')}
                </span>
              </a>
              {previews[idx]?.label !== undefined && previews[idx]?.label !== '' && (
                <figcaption className="border-t border-edge-subtle px-2.5 py-1.5 text-xs text-ink-soft">
                  {previews[idx]?.label}
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      )}
      {lightboxIndex !== null && items[lightboxIndex] !== undefined && (
        <Lightbox
          images={items}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
          src={items[lightboxIndex].src}
          alt={items[lightboxIndex].alt}
        />
      )}
    </Section>
  );
}
