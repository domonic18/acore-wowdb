import type { TooltipPayload } from '@acore-wowdb/shared';

import { qualityColor } from '../../lib/quality';

export interface TooltipCardProps {
  readonly payload: TooltipPayload;
  readonly className?: string;
}

/** 纯 React 节点渲染游戏原版黑框 Tooltip，绝不使用 dangerouslySetInnerHTML */
export function TooltipCard({ payload, className = '' }: TooltipCardProps) {
  return (
    <div
      className={`max-w-[340px] rounded border border-[#3d3d3d] bg-[#111111]/95 px-3 py-2 text-left text-xs leading-5 text-[#ffd100] shadow-lg ${className}`}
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
