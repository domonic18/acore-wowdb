import type { EntityModel } from '@acore-wowdb/shared';
import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { useLocale } from '../lib/i18n';
import type { MessageKey } from '../lib/i18n/messages.zh-CN';
import type { AnimationState } from '../lib/m2/animationIds';
import { createViewer, type ModelViewerHandle } from '../lib/m2/viewer/create-viewer';
import { Button } from './ui/Button';
import { Checkbox } from './ui/Checkbox';
import { SelectField } from './ui/SelectField';
import { Spinner } from './ui/Skeleton';

const ANIMATION_LABEL_KEYS: Record<'stand' | 'walk' | 'run', MessageKey> = {
  stand: 'models.animation.stand',
  walk: 'models.animation.walk',
  run: 'models.animation.run',
};

export default function ModelViewer({ model }: { readonly model: EntityModel }) {
  const { t } = useLocale();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<ModelViewerHandle | null>(null);
  const wireframeRef = useRef(false);
  const autoRotateRef = useRef(true);
  const animationRef = useRef<AnimationState>('stand');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorKind, setErrorKind] = useState<'webgl' | 'load'>('load');
  const [reloadToken, setReloadToken] = useState(0);
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [animation, setAnimation] = useState<AnimationState>('stand');
  const [states, setStates] = useState<readonly AnimationState[]>([]);

  useEffect(() => {
    wireframeRef.current = wireframe;
    viewerRef.current?.setWireframe(wireframe);
  }, [wireframe]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    viewerRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  useEffect(() => {
    animationRef.current = animation;
    viewerRef.current?.playAnimation(animation);
  }, [animation]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    viewerRef.current = null;
    setStatus('loading');
    setStates([]);

    createViewer(container, model)
      .then((viewer) => {
        if (cancelled) {
          viewer.dispose();
          return;
        }
        viewerRef.current = viewer;
        viewer.setWireframe(wireframeRef.current);
        viewer.setAutoRotate(autoRotateRef.current);
        viewer.playAnimation(animationRef.current);
        setStates(viewer.states);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setErrorKind(
          error instanceof Error && error.message === 'WEBGL_UNAVAILABLE' ? 'webgl' : 'load',
        );
        setStatus('error');
      });

    return () => {
      cancelled = true;
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
  }, [model, reloadToken]);

  return (
    <div className="space-y-2">
      {status === 'loading' && (
        <div className="flex h-80 flex-col items-center justify-center gap-3 rounded-md border border-edge-subtle bg-canvas text-sm text-ink-soft">
          <Spinner className="h-5 w-5" />
          {t('models.loading')}
        </div>
      )}
      {status === 'error' && (
        <div className="flex h-80 flex-col items-center justify-center gap-3 rounded-md border border-edge-subtle bg-canvas text-sm text-ink-soft">
          <p>{errorKind === 'webgl' ? t('models.webglUnavailable') : t('models.error')}</p>
          {errorKind === 'load' && (
            <Button onClick={() => setReloadToken((token) => token + 1)}>
              {t('models.retry')}
            </Button>
          )}
        </div>
      )}
      <div
        ref={containerRef}
        className={`h-80 w-full overflow-hidden rounded-md border border-edge-subtle bg-canvas bg-[radial-gradient(ellipse_at_50%_38%,#1b2230_0%,#0b0d10_72%)] ${status === 'ready' ? '' : 'hidden'}`}
      />
      {status === 'ready' && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-edge-subtle bg-canvas px-2.5 py-1.5 text-xs text-ink-soft">
          {states.length > 0 && (
            <label className="flex items-center gap-1.5">
              <span className="text-ink-muted">{t('models.controls.animation')}</span>
              <span className="inline-block w-24">
                <SelectField
                  aria-label={t('models.controls.animation')}
                  className="[&>select]:py-1 [&>select]:text-xs"
                  value={animation}
                  onChange={(event) => setAnimation(event.target.value as AnimationState)}
                >
                  {states.map((state) => (
                    <option key={state} value={state}>
                      {t(ANIMATION_LABEL_KEYS[state as 'stand' | 'walk' | 'run'])}
                    </option>
                  ))}
                </SelectField>
              </span>
            </label>
          )}
          <Checkbox
            label={t('models.controls.autoRotate')}
            checked={autoRotate}
            onChange={(event) => setAutoRotate(event.target.checked)}
          />
          <Checkbox
            label={t('models.controls.wireframe')}
            checked={wireframe}
            onChange={(event) => setWireframe(event.target.checked)}
          />
          <Button className="ml-auto" onClick={() => viewerRef.current?.resetCamera()}>
            <RotateCcw size={12} aria-hidden="true" />
            {t('models.controls.reset')}
          </Button>
        </div>
      )}
    </div>
  );
}
