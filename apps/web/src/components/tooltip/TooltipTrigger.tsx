import type { TooltipEntityType } from '@acore-wowdb/shared';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { useTooltip } from './hooks';
import { TooltipCard } from './TooltipCard';

export interface TooltipTriggerProps {
  readonly type: TooltipEntityType;
  readonly id: number;
  readonly children: ReactNode;
}

const HOVER_DELAY_MS = 120;
const CARD_MAX_WIDTH = 340;
const VIEWPORT_MARGIN = 12;

export function TooltipTrigger({ type, id, children }: TooltipTriggerProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const timerRef = useRef<number | undefined>(undefined);
  const anchorRef = useRef<HTMLSpanElement | null>(null);

  const { data } = useTooltip(type, id, open);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  function updatePosition() {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect) return;
    const viewportW = window.innerWidth || 1024;
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, rect.left),
      Math.max(VIEWPORT_MARGIN, viewportW - CARD_MAX_WIDTH - VIEWPORT_MARGIN),
    );
    const top = rect.bottom + 8;
    setCoords({ top, left });
  }

  function handleOpen() {
    updatePosition();
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      updatePosition();
      setOpen(true);
    }, HOVER_DELAY_MS);
  }

  function handleClose() {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    setOpen(false);
  }

  return (
    <span
      ref={anchorRef}
      className="inline-flex items-center"
      onMouseEnter={handleOpen}
      onMouseLeave={handleClose}
      onFocus={handleOpen}
      onBlur={handleClose}
    >
      {children}
      {open && data && (
        <div
          role="tooltip"
          style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
          className="pointer-events-none fixed z-50"
        >
          <TooltipCard payload={data} />
        </div>
      )}
    </span>
  );
}
