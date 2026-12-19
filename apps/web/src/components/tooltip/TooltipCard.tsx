import type { TooltipPayload } from '@acore-wowdb/shared';

import { cn } from '../../lib/cn';
import { qualityColor } from '../../lib/quality';

export interface TooltipCardProps {
  readonly payload: TooltipPayload;
  /** popover：悬浮浮窗（限宽 340px）；block：详情页预览区（填满容器宽度） */
  readonly layout?: 'popover' | 'block';
}

/** 纯 React 节点渲染游戏原版黑框 Tooltip，绝不使用 dangerouslySetInnerHTML */
export function TooltipCard({ payload, layout = 'popover' }: TooltipCardProps) {
  return (
    <div
      className={cn(
        'rounded-md border border-edge bg-canvas/95 px-3 py-2 text-left text-xs leading-5 text-gold shadow-pop',
        layout === 'popover' ? 'max-w-[340px]' : 'w-full',
      )}
    >
      <div
        className="mb-1 text-sm font-bold leading-snug"
        style={{ color: qualityColor(payload.quality) }}
      >
        {payload.nameZh}
      </div>
      {payload.lines.map((line, index) => (
        <div
          key={`${index}-${line.text}`}
          className="whitespace-pre-wrap"
          style={{
            color: line.color,
            paddingLeft: line.indent ? `${line.indent * 10}px` : undefined,
          }}
        >
          {line.text}
        </div>
      ))}
    </div>
  );
}
