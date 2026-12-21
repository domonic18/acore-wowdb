import type { TooltipLine, TooltipPayload, TooltipSocketColor } from '@acore-wowdb/shared';

import { qualityColor } from './quality-colors.js';

export const TOOLTIP_HOST_ID = 'wowdb-tooltip-host';

/** 头部图标外置所需的最小视口左缘（44px 图标 + 12px 间距），不足则内联到名字左侧 */
export const ICON_OUTSIDE_MIN_LEFT_PX = 60;

const SVG_NS = 'http://www.w3.org/2000/svg';

/** 插槽图标配色的本地副本（不可值导入 shared）：ItemSocketColor 1 多彩 / 2 红 / 4 黄 / 8 蓝 */
const SOCKET_COLORS: Readonly<Record<TooltipSocketColor, readonly [string, string]>> = {
  meta: ['#b060ff', '#5a2a8a'],
  red: ['#ff3a3a', '#8a1414'],
  yellow: ['#ffd100', '#8a6a00'],
  blue: ['#3a7aff', '#143a8a'],
};

/** 金 / 银 / 铜币配色（主体色 + 描边） */
const COIN_COLORS = [
  ['#ffd100', '#8a6a00'],
  ['#c8c8c8', '#6f6f6f'],
  ['#e26a3a', '#8a3a14'],
] as const;

const STYLE = `
:host { all: initial; }
.tip {
  position: fixed;
  z-index: 2147483647;
  max-width: 300px;
  padding: 6px 10px 8px;
  background: linear-gradient(180deg, #0e0b07, #2a1f12);
  border: 1px solid #4b3b23;
  border-radius: 4px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.7);
  color: #fff;
  font: 12px/17px Verdana, 'Microsoft YaHei', sans-serif;
  text-align: left;
  pointer-events: none;
}
.tip[hidden] { display: none; }
.head { display: flex; align-items: flex-start; gap: 6px; margin-bottom: 4px; }
.name { font-size: 14px; line-height: 19px; font-weight: 700; }
.icon { flex: none; width: 44px; height: 44px; border: 1px solid #4b3b23; background: #000; }
.tip.out .icon { position: absolute; top: -1px; right: 100%; margin-right: 12px; }
.line { white-space: pre-wrap; }
.both { display: flex; justify-content: space-between; gap: 16px; }
.r { text-align: right; }
.small { color: #9d9d9d; font-size: 11px; }
.gap { height: 8px; }
.line > svg { vertical-align: -2px; margin-right: 4px; }
.coins { display: inline-flex; align-items: center; gap: 3px; vertical-align: middle; }
`;

export interface Renderer {
  show(payload: TooltipPayload, anchor: HTMLElement, iconUrl?: string): void;
  hide(): void;
}

function withAttrs<T extends Element>(el: T, attrs: Record<string, string>): T {
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el;
}

/** 宝石质感小圆（金币 / 插槽色共用）：主体圆 + 可选暗芯 + 左上高光 */
function gem(
  doc: Document,
  size: number,
  fill: string,
  stroke: string,
  core = false,
): SVGSVGElement {
  const c = size / 2;
  const svg = withAttrs(doc.createElementNS(SVG_NS, 'svg'), {
    width: String(size),
    height: String(size),
    viewBox: `0 0 ${size} ${size}`,
    'aria-hidden': 'true',
  });
  svg.append(
    withAttrs(doc.createElementNS(SVG_NS, 'circle'), {
      cx: String(c),
      cy: String(c),
      r: String(c - 1),
      fill,
      stroke,
      'stroke-width': '1.2',
    }),
  );
  if (core) {
    svg.append(
      withAttrs(doc.createElementNS(SVG_NS, 'circle'), {
        cx: String(c),
        cy: String(c),
        r: String(size * 0.19),
        fill: 'rgba(0,0,0,0.25)',
      }),
    );
  }
  svg.append(
    withAttrs(doc.createElementNS(SVG_NS, 'ellipse'), {
      cx: String(size * 0.36),
      cy: String(size * 0.3),
      rx: String(size * 0.17),
      ry: String(size * 0.1),
      fill: 'rgba(255,255,255,0.5)',
    }),
  );
  return svg;
}

function coins(doc: Document, copper: number): HTMLSpanElement {
  const wrap = doc.createElement('span');
  wrap.className = 'coins';
  const tiers: [number, readonly [string, string]][] = [
    [Math.floor(copper / 10000), COIN_COLORS[0]],
    [Math.floor((copper % 10000) / 100), COIN_COLORS[1]],
    [copper % 100, COIN_COLORS[2]],
  ];
  for (const [amount, [fill, stroke]] of tiers) {
    if (amount <= 0) continue;
    const num = doc.createElement('span');
    num.textContent = String(amount);
    wrap.append(num, gem(doc, 14, fill, stroke));
  }
  return wrap;
}

function renderLine(doc: Document, line: TooltipLine): HTMLDivElement {
  const row = doc.createElement('div');
  if (line.text === '') {
    row.className = 'gap';
    return row;
  }

  row.className = 'line';
  if (line.color) row.style.color = line.color;
  if (line.indent) row.style.paddingLeft = `${line.indent * 10}px`;
  if (line.socket) row.append(gem(doc, 14, ...SOCKET_COLORS[line.socket], true));

  let main = line.text;
  let small: string | undefined;
  let right: string | undefined;
  // parts 已覆盖整行文本，不再拆 right / small
  if (!line.parts) {
    if (line.right && main.endsWith(line.right)) {
      right = line.right;
      main = main.slice(0, -right.length).trimEnd();
    }
    if (line.small && main.endsWith(line.small)) {
      small = line.small;
      main = main.slice(0, -small.length);
    }
  }

  if (line.parts) {
    for (const part of line.parts) {
      const span = doc.createElement('span');
      span.textContent = part.text;
      if (part.color) span.style.color = part.color;
      row.append(span);
    }
  } else if (line.copper !== undefined) {
    // 金钱行约定 text = '<label>：<formatMoney(copper)>'：保留 label，金额换成币图标
    const colon = main.indexOf('：');
    row.append(doc.createTextNode(colon > 0 ? main.slice(0, colon + 1) : ''));
    row.append(coins(doc, line.copper));
  } else {
    row.append(doc.createTextNode(main));
  }

  if (small) {
    const span = doc.createElement('span');
    span.className = 'small';
    span.textContent = small;
    row.append(span);
  }
  if (right) {
    row.classList.add('both');
    const span = doc.createElement('span');
    span.className = 'r';
    span.textContent = right;
    row.append(span);
  }
  return row;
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

  /** 定位到锚点下方并钳在视口内，返回最终左缘（供头部图标决定外置还是内联） */
  function position(target: HTMLDivElement, anchor: HTMLElement): number {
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
    return left;
  }

  return {
    show(payload: TooltipPayload, anchor: HTMLElement, iconUrl?: string): void {
      const target = ensure();
      target.replaceChildren();

      const head = doc.createElement('div');
      head.className = 'head';
      if (iconUrl) {
        const icon = doc.createElement('img');
        icon.className = 'icon';
        icon.src = iconUrl;
        icon.width = 44;
        icon.height = 44;
        icon.alt = '';
        head.append(icon);
      }
      const name = doc.createElement('div');
      name.className = 'name';
      name.textContent = payload.nameZh;
      name.style.color = qualityColor(payload.quality);
      head.append(name);
      target.append(head);

      for (const line of payload.lines) target.append(renderLine(doc, line));

      target.hidden = false;
      const left = position(target, anchor);
      target.classList.toggle('out', Boolean(iconUrl) && left >= ICON_OUTSIDE_MIN_LEFT_PX);
    },

    hide(): void {
      if (box) box.hidden = true;
    },
  };
}
