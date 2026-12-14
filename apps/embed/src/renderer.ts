import type { TooltipPayload } from '@acore-wowdb/shared';

import { qualityColor } from './quality-colors.js';

export const TOOLTIP_HOST_ID = 'wowdb-tooltip-host';

const STYLE = `
:host { all: initial; }
.tip {
  position: fixed;
  z-index: 2147483647;
  max-width: 340px;
  padding: 8px 10px;
  background: #111;
  border: 1px solid #3d3d3d;
  border-radius: 3px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.6);
  color: #ffd100;
  font: 12px/1.5 Verdana, 'Microsoft YaHei', sans-serif;
  text-align: left;
  pointer-events: none;
}
.tip[hidden] { display: none; }
.name { font-size: 14px; font-weight: 700; margin-bottom: 4px; }
.line { white-space: pre-wrap; }
`;

export interface Renderer {
  show(payload: TooltipPayload, anchor: HTMLElement): void;
  hide(): void;
}

/**
 * Shadow DOM 单例渲染器：样式与宿主页面完全隔离，全部文本走 textContent，杜绝 XSS。
 */
export function createRenderer(doc: Document): Renderer {
  let box: HTMLDivElement | undefined;

  function ensure(): HTMLDivElement {
    if (box) return box;

    const host = doc.createElement('div');
    host.id = TOOLTIP_HOST_ID;
    const root = host.attachShadow({ mode: 'open' });

    const style = doc.createElement('style');
    style.textContent = STYLE;

    box = doc.createElement('div');
    box.className = 'tip';
    box.hidden = true;

    root.append(style, box);
    doc.body.append(host);
    return box;
  }

  function position(target: HTMLDivElement, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    const view = doc.defaultView;
    const viewportWidth = view?.innerWidth ?? 0;
    const viewportHeight = view?.innerHeight ?? 0;

    let top = rect.bottom + 8;
    if (viewportHeight > 0 && top + target.offsetHeight > viewportHeight) {
      top = Math.max(8, rect.top - target.offsetHeight - 8);
    }

    let left = rect.left;
    if (viewportWidth > 0 && left + target.offsetWidth > viewportWidth) {
      left = Math.max(8, viewportWidth - target.offsetWidth - 8);
    }

    target.style.top = `${top}px`;
    target.style.left = `${left}px`;
  }

  return {
    show(payload: TooltipPayload, anchor: HTMLElement): void {
      const target = ensure();
      target.replaceChildren();

      const name = doc.createElement('div');
      name.className = 'name';
      name.textContent = payload.nameZh;
      name.style.color = qualityColor(payload.quality);
      target.append(name);

      for (const line of payload.lines) {
        const row = doc.createElement('div');
        row.className = 'line';
        row.textContent = line.text;
        if (line.color) row.style.color = line.color;
        if (line.indent) row.style.paddingLeft = `${line.indent * 10}px`;
        target.append(row);
      }

      target.hidden = false;
      position(target, anchor);
    },

    hide(): void {
      if (box) box.hidden = true;
    },
  };
}
