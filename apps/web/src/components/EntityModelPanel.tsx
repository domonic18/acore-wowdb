import type { EntityModel } from '@acore-wowdb/shared';
import { Suspense, lazy } from 'react';

import { env } from '../lib/env';
import { useLocale } from '../lib/i18n';
import { Section } from './ui/Section';

const ModelViewer = lazy(() => import('./ModelViewer'));

/** 实体详情页「3D 模型」区：无模型不渲染；资产前缀为空时降级为模型键文本，不加载 WebGL chunk */
export function EntityModelPanel({ model }: { readonly model?: EntityModel | null }) {
  const { t } = useLocale();
  if (!model) return null;

  return (
    <Section title={t('models.title')}>
      {env.assetBaseUrl === '' ? (
        <p className="text-xs text-ink-muted">
          {t('models.degraded', { m2: model.m2Key, skin: model.skinKey })}
        </p>
      ) : (
        <Suspense fallback={<p className="text-sm text-ink-soft">{t('models.loading')}</p>}>
          <ModelViewer model={model} />
        </Suspense>
      )}
    </Section>
  );
}
