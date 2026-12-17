import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { useLocale } from '../../lib/i18n';
import { IconButton } from './Button';

export interface LightboxImage {
  readonly src: string;
  readonly alt: string;
  readonly caption?: string;
  readonly original?: string;
}

export interface LightboxProps {
  readonly src: string;
  readonly alt: string;
  readonly caption?: string;
  readonly original?: string;
  readonly images?: readonly LightboxImage[];
  readonly index?: number;
  readonly onIndexChange?: (index: number) => void;
  readonly onClose: () => void;
}

/** 预览图灯箱：Esc / 遮罩关闭，← → 切换多图，锁定滚动并归还焦点 */
export function Lightbox({
  src,
  alt,
  caption,
  original,
  images,
  index = 0,
  onIndexChange,
  onClose,
}: LightboxProps) {
  const { t } = useLocale();
  const closeRef = useRef<HTMLButtonElement>(null);
  const handlersRef = useRef({ onClose, onIndexChange });
  useEffect(() => {
    handlersRef.current = { onClose, onIndexChange };
  }, [onClose, onIndexChange]);
  const items: readonly LightboxImage[] =
    images !== undefined && images.length > 0 ? images : [{ src, alt, caption, original }];
  const total = items.length;
  const safeIndex = Math.min(Math.max(0, index), total - 1);
  const current = items[safeIndex];
  const canSwitch = total > 1 && onIndexChange !== undefined;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        handlersRef.current.onClose();
      } else if (event.key === 'ArrowLeft' && canSwitch) {
        handlersRef.current.onIndexChange?.((safeIndex - 1 + total) % total);
      } else if (event.key === 'ArrowRight' && canSwitch) {
        handlersRef.current.onIndexChange?.((safeIndex + 1) % total);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [canSwitch, safeIndex, total]);

  if (current === undefined) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm animate-fade-in"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('previews.lightboxLabel')}
        className="relative flex max-h-full w-full max-w-5xl flex-col items-center gap-3 animate-scale-in"
      >
        <div className="absolute right-0 top-0 z-10 flex items-center gap-2">
          {canSwitch && (
            <span className="rounded-full border border-edge bg-canvas/80 px-2.5 py-1 text-xs tabular-nums text-ink-soft">
              {t('previews.counter', { index: safeIndex + 1, total })}
            </span>
          )}
          <IconButton
            ref={closeRef}
            aria-label={t('common.close')}
            size="md"
            className="bg-canvas/80"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </IconButton>
        </div>

        <div className="relative flex w-full items-center justify-center">
          {canSwitch && (
            <IconButton
              aria-label={t('previews.prev')}
              size="md"
              className="absolute left-2 z-10 bg-canvas/80"
              onClick={() => onIndexChange?.((safeIndex - 1 + total) % total)}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </IconButton>
          )}
          <img
            src={current.src}
            alt={current.alt}
            className="max-h-[78vh] w-auto max-w-full rounded-panel border border-edge bg-canvas object-contain shadow-pop"
          />
          {canSwitch && (
            <IconButton
              aria-label={t('previews.next')}
              size="md"
              className="absolute right-2 z-10 bg-canvas/80"
              onClick={() => onIndexChange?.((safeIndex + 1) % total)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </IconButton>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-ink-soft">
          {current.caption !== undefined && current.caption !== '' && (
            <p className="text-center">{current.caption}</p>
          )}
          {current.original !== undefined && current.original !== '' && (
            <a
              href={current.original}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-gold hover:text-gold-bright hover:underline"
            >
              {t('previews.original')}
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
