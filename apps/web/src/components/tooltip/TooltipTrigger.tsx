import type { TooltipEntityType } from '@acore-wowdb/shared';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { useTooltip } from './hooks';
import { TOOLTIP_ICON_OVERHANG_PX, TooltipCard } from './TooltipCard';

export interface TooltipTriggerProps {
  readonly type: TooltipEntityType;
  readonly id: number;
  readonly children: ReactNode;
}

const HOVER_DELAY_MS = 120;
const EXIT_ANIMATION_MS = 120;
const CARD_MAX_WIDTH = 340;
const VIEWPORT_MARGIN = 12;

type Phase = 'hidden' | 'shown' | 'leaving';

export function TooltipTrigger({ type, id, children }: TooltipTriggerProps) {
  const [phase, setPhase] = useState<Phase>('hidden');
  const [coords, setCoords] = useState<{ top: number; anchorLeft: number; viewportW: number }>({
    top: 0,
    anchorLeft: 0,
    viewportW: 1024,
  });
  const timerRef = useRef<number | undefined>(undefined);
  const exitTimerRef = useRef<number | undefined>(undefined);
  const phaseRef = useRef<Phase>('hidden');
  const anchorRef = useRef<HTMLSpanElement | null>(null);

  const { data } = useTooltip(type, id, phase !== 'hidden');

  const updatePhase = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
      if (exitTimerRef.current !== undefined) window.clearTimeout(exitTimerRef.current);
    };
  }, []);

  function updatePosition() {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect) return;
    setCoords({
      top: rect.bottom + 8,
      anchorLeft: rect.left,
      viewportW: window.innerWidth || 1024,
    });
  }

  // 左右钳位在渲染期按锚点与载荷计算：数据晚于首次定位到达时也能修正图标位置
  const left = Math.min(
    Math.max(VIEWPORT_MARGIN, coords.anchorLeft),
    Math.max(VIEWPORT_MARGIN, coords.viewportW - CARD_MAX_WIDTH - VIEWPORT_MARGIN),
  );
  // 头部图标外置（Wowhead 样式）需要卡片左侧留出图标宽度；靠近视口左缘时改为内联
  const iconPlacement =
    data?.icon && left >= VIEWPORT_MARGIN + TOOLTIP_ICON_OVERHANG_PX ? 'outside' : 'inline';

  function handleOpen() {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    if (exitTimerRef.current !== undefined) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = undefined;
    }
    if (phaseRef.current !== 'hidden') {
      updatePosition();
      updatePhase('shown');
      return;
    }
    updatePosition();
    timerRef.current = window.setTimeout(() => {
      updatePosition();
      updatePhase('shown');
    }, HOVER_DELAY_MS);
  }

  function handleClose() {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    if (exitTimerRef.current !== undefined) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = undefined;
    }
    if (phaseRef.current !== 'shown') {
      updatePhase('hidden');
      return;
    }
    updatePhase('leaving');
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = undefined;
      updatePhase('hidden');
    }, EXIT_ANIMATION_MS);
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
      {phase !== 'hidden' && data && (
        <div
          role="tooltip"
          style={{ top: `${coords.top}px`, left: `${left}px` }}
          className={`pointer-events-none fixed z-50 ${
            phase === 'leaving' ? 'animate-fade-out' : 'animate-fade-in-up'
          }`}
        >
          <TooltipCard payload={data} iconPlacement={iconPlacement} />
        </div>
      )}
    </span>
  );
}
