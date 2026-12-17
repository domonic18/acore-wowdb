import type { EntityModel } from '@acore-wowdb/shared';
import { Suspense, lazy } from 'react';

import { env } from '../lib/env';
import { useLocale } from '../lib/i18n';

const ModelViewer = lazy(() => import('./ModelViewer'));

/** 实体详情页「3D 模型」区：无模型不渲染；资产前缀为空时降级为模型键文本，不加载 WebGL chunk */
export function EntityModelPanel({ model }: { readonly model?: EntityModel | null }) {
  const { t } = useLocale();
  if (!model) return null;

  return (
    <section className="rounded border border-[#2a2d33] bg-[#12151a] p-4">
      <h2 className="mb-3 text-sm font-bold text-[#ffd100]">{t('models.title')}</h2>
      {env.assetBaseUrl === '' ? (
        <p className="text-xs text-[#7d7a70]">
          {t('models.degraded', { m2: model.m2Key, skin: model.skinKey })}
        </p>
      ) : (
        <Suspense fallback={<p className="text-sm text-[#a39f93]">{t('models.loading')}</p>}>
          <ModelViewer model={model} />
        </Suspense>
      )}
    </section>
  );
}
