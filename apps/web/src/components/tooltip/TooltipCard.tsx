import type { TooltipLine, TooltipPayload } from '@acore-wowdb/shared';

import { cn } from '../../lib/cn';
import { qualityColor } from '../../lib/quality';
import { ItemIcon } from '../ItemIcon';
import { MoneyCoins, moneyLineLabel } from './MoneyCoins';
import { SocketIcon } from './SocketIcon';

export interface TooltipCardProps {
  readonly payload: TooltipPayload;
  /** popover：悬浮浮窗（限宽 340px）；block：详情页预览区（填满容器宽度） */
  readonly layout?: 'popover' | 'block';
  /**
   * 头部图标位置：outside 悬浮于卡片左上角外侧（Wowhead 样式，宿主须保证左侧留白 ≥ TOOLTIP_ICON_OVERHANG_PX）；
   * inline 内联在名字左侧（窄屏 / 靠近视口左缘时）
   */
  readonly iconPlacement?: 'outside' | 'inline';
}

/** 头部图标外置时伸出卡片左侧的宽度（44px 图标 + 12px 间距） */
export const TOOLTIP_ICON_OVERHANG_PX = 56;

/** 契约保证 suffix 是 text 的后缀（superRefine），这里拆出前段供两端 / 小字排版 */
function stripSuffix(text: string, suffix: string): string {
  return text.endsWith(suffix) ? text.slice(0, text.length - suffix.length) : text;
}

function lineStyle(line: TooltipLine) {
  return {
    color: line.color,
    paddingLeft: line.indent ? `${line.indent * 10}px` : undefined,
  };
}

/**
 * 单行结构化渲染：无可选字段时与纯文本完全一致；`text` 永远是完整回退，
 * right / small 从 text 尾部拆出，parts 按 superRefine 保证与 text 等价
 */
function TooltipLineView({ line }: { readonly line: TooltipLine }) {
  if (line.text === '') return <div aria-hidden="true" className="h-2" />;

  const socket = line.socket ? <SocketIcon color={line.socket} /> : null;

  if (line.copper !== undefined) {
    const label = moneyLineLabel(line);
    return (
      <div style={lineStyle(line)} className="whitespace-pre-wrap">
        {label ? `${label}：` : null}
        <MoneyCoins copper={line.copper} text={line.text} />
      </div>
    );
  }

  if (line.parts && line.parts.length > 0) {
    return (
      <div style={lineStyle(line)} className="whitespace-pre-wrap">
        {socket}
        {line.parts.map((part, index) => (
          <span
            key={`${index}-${part.text}`}
            style={part.color ? { color: part.color } : undefined}
          >
            {part.text}
          </span>
        ))}
      </div>
    );
  }

  if (line.right) {
    return (
      <div style={lineStyle(line)} className="flex justify-between gap-8 whitespace-pre-wrap">
        <span>{stripSuffix(line.text, line.right).trimEnd()}</span>
        <span className="text-right">{line.right}</span>
      </div>
    );
  }

  if (line.small) {
    return (
      <div style={lineStyle(line)} className="whitespace-pre-wrap">
        {socket}
        {stripSuffix(line.text, line.small)}
        <span className="text-[11px] text-ink-muted">{line.small}</span>
      </div>
    );
  }

  return (
    <div style={lineStyle(line)} className="whitespace-pre-wrap">
      {socket}
      {line.text}
    </div>
  );
}

/** 纯 React 节点渲染游戏原版黑框 Tooltip，绝不使用 dangerouslySetInnerHTML */
export function TooltipCard({
  payload,
  layout = 'popover',
  iconPlacement = 'inline',
}: TooltipCardProps) {
  const headerIcon = payload.icon ? (
    <ItemIcon
      icon={payload.icon}
      name={payload.nameZh}
      quality={payload.quality}
      size="xl"
      decorative
    />
  ) : null;
  const iconOutside = headerIcon !== null && iconPlacement === 'outside';

  return (
    <div className={cn('relative', layout === 'popover' ? 'max-w-[340px]' : 'w-full')}>
      {iconOutside && <div className="absolute top-0 right-full mr-3">{headerIcon}</div>}
      <div className="rounded-md border border-edge bg-canvas/95 px-3 py-2 text-left text-xs leading-[17px] text-gold shadow-pop">
        <div className="mb-1 flex items-start gap-2">
          {!iconOutside && headerIcon}
          <div
            className="text-sm leading-[19px] font-bold"
            style={{ color: qualityColor(payload.quality) }}
          >
            {payload.nameZh}
          </div>
        </div>
        {payload.lines.map((line, index) => (
          <TooltipLineView key={`${index}-${line.text}`} line={line} />
        ))}
      </div>
    </div>
  );
}
