import type { EntityPreview } from '@acore-wowdb/shared';

import { env } from '../lib/env';
import { useLocale } from '../lib/i18n';

/** 实体详情页「生态预览图」区：无预览图不渲染；资产前缀为空时降级为图片键文本，不发请求 */
export function EntityPreviewsPanel({
  previews,
}: {
  readonly previews?: readonly EntityPreview[] | null;
}) {
  const { t } = useLocale();
  if (!previews || previews.length === 0) return null;

  return (
    <section className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-[#ffd100]">{t('previews.title')}</h2>
        <span className="text-xs text-[#a39f93]">
          {t('previews.total', { count: previews.length })}
        </span>
      </div>
      {env.assetBaseUrl === '' ? (
        <p className="text-xs text-[#7d7a70]">
          {t('previews.degraded', { keys: previews.map((preview) => preview.key).join(', ') })}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {previews.map((preview, idx) => {
            const src = `${env.assetBaseUrl}/previews/${preview.key}`;
            const label = preview.label || t('previews.fallbackLabel', { index: idx + 1 });
            return (
              <figure
                key={`${preview.key}-${idx}`}
                className="overflow-hidden rounded border border-[#2a2d33] bg-[#0b0d10]"
              >
                <a href={src} target="_blank" rel="noreferrer" className="block">
                  <img src={src} alt={label} loading="lazy" className="h-auto w-full" />
                </a>
                {preview.label !== '' && (
                  <figcaption className="border-t border-[#2a2d33] px-2 py-1 text-xs text-[#a39f93]">
                    {preview.label}
                  </figcaption>
                )}
              </figure>
            );
          })}
        </div>
      )}
    </section>
  );
}
