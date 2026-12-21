import type { TooltipPayload } from '@acore-wowdb/shared';
import { beforeEach, describe, expect, it } from 'vitest';

import { TOOLTIP_HOST_ID, createRenderer } from './renderer.js';

function payload(overrides: Partial<TooltipPayload> = {}): TooltipPayload {
  return {
    key: 'item:49623',
    entityType: 'item',
    id: 49623,
    nameZh: '影之哀伤',
    nameEn: 'Shadowmourne',
    quality: 6,
    icon: 'inv_axe_2h_artifactmournfang_d_01',
    lines: [{ text: '双手斧' }, { text: '装备：击中时吸取灵魂', color: '#1eff00', indent: 1 }],
    url: 'https://db.example.com/item/49623',
    ...overrides,
  };
}

function shadow(): ShadowRoot {
  const host = document.getElementById(TOOLTIP_HOST_ID);
  expect(host).not.toBeNull();
  const root = host!.shadowRoot;
  expect(root).not.toBeNull();
  return root!;
}

function tip(): HTMLDivElement {
  return shadow().querySelector('.tip') as HTMLDivElement;
}

/** 锚点离视口左缘 leftPx 像素（jsdom 的 getBoundingClientRect 恒为 0，需按用例钉死） */
function anchorAt(leftPx: number): HTMLAnchorElement {
  const anchor = document.createElement('a');
  anchor.getBoundingClientRect = () =>
    ({ left: leftPx, right: leftPx + 100, top: 10, bottom: 30, width: 100, height: 20 }) as DOMRect;
  document.body.append(anchor);
  return anchor;
}

const ICON_URL = 'https://assets.example.test/wowdb/icons/inv_axe_113.webp';

beforeEach(() => {
  document.body.replaceChildren();
});

describe('createRenderer', () => {
  it('渲染到 Shadow DOM 单例，宿主页面不受样式污染', () => {
    const anchor = document.createElement('a');
    document.body.append(anchor);

    createRenderer(document).show(payload(), anchor);

    const root = shadow();
    expect(root.querySelector('.name')?.textContent).toBe('影之哀伤');
    expect(root.querySelectorAll('.line')).toHaveLength(2);
    expect(document.querySelectorAll('.tip')).toHaveLength(0);
    expect(root.querySelector('img')).toBeNull();
  });

  it('缩进与颜色按行应用', () => {
    const anchor = document.createElement('a');
    document.body.append(anchor);

    createRenderer(document).show(payload(), anchor);

    const second = shadow().querySelectorAll('.line')[1] as HTMLDivElement;
    expect(second.style.color).not.toBe('');
    expect(second.style.paddingLeft).toBe('10px');
  });

  it('当行不带可选字段时应与纯文本渲染一致且不产生币图 / 插槽图标', () => {
    createRenderer(document).show(
      payload({ lines: [{ text: '拾取后绑定', color: '#ffffff' }] }),
      anchorAt(0),
    );

    const row = shadow().querySelector('.line') as HTMLDivElement;
    expect(row.textContent).toBe('拾取后绑定');
    expect(row.querySelector('svg')).toBeNull();
    expect(row.className).toBe('line');
  });

  it('当行为金钱行时应按非零档渲染数字与币图标且不显示文字金额', () => {
    createRenderer(document).show(
      payload({
        lines: [{ text: '卖价：50金47银62铜', color: '#ffffff', copper: 504762 }],
      }),
      anchorAt(0),
    );

    const row = shadow().querySelector('.line') as HTMLDivElement;
    expect(row.firstChild?.textContent).toBe('卖价：');
    const coins = row.querySelector('.coins') as HTMLSpanElement;
    expect([...coins.querySelectorAll('span')].map((span) => span.textContent)).toEqual([
      '50',
      '47',
      '62',
    ]);
    expect(coins.querySelectorAll('svg')).toHaveLength(3);
    expect(row.textContent).not.toContain('金');
  });

  it.each<[string, number, string[], number]>([
    ['3 金 50 银', 35000, ['3', '50'], 2],
    ['50 铜', 50, ['50'], 1],
    ['0', 0, [], 0],
  ])('当卖价为%s时应只出非零档位', (_label, copper, amounts, svgCount) => {
    createRenderer(document).show(
      payload({ lines: [{ text: `卖价：${copper}`, color: '#ffffff', copper }] }),
      anchorAt(0),
    );

    const coins = shadow().querySelector('.coins') as HTMLSpanElement;
    expect([...coins.querySelectorAll('span')].map((span) => span.textContent)).toEqual(amounts);
    expect(coins.querySelectorAll('svg')).toHaveLength(svgCount);
  });

  it('当行带右列时应两端对齐渲染左右两段并去掉左段尾空格', () => {
    createRenderer(document).show(
      payload({
        lines: [
          { text: '双手  斧', color: '#ffffff', right: '斧' },
          { text: '954 - 1592 伤害  速度 3.70', color: '#ffffff', right: '速度 3.70' },
        ],
      }),
      anchorAt(0),
    );

    const rows = shadow().querySelectorAll('.line');
    expect(rows[0]?.className).toBe('line both');
    expect(rows[0]?.firstChild?.textContent).toBe('双手');
    expect(rows[0]?.querySelector('.r')?.textContent).toBe('斧');
    expect(rows[1]?.firstChild?.textContent).toBe('954 - 1592 伤害');
    expect(rows[1]?.querySelector('.r')?.textContent).toBe('速度 3.70');
  });

  it('当行带插槽图标时应在行首渲染对应配色的 SVG', () => {
    createRenderer(document).show(
      payload({
        lines: [
          { text: '多彩插槽：朴素龙眼石', color: '#9d9d9d', socket: 'meta' },
          { text: '红色插槽', color: '#9d9d9d', socket: 'red' },
          { text: '黄色插槽', color: '#9d9d9d', socket: 'yellow' },
          { text: '蓝色插槽', color: '#9d9d9d', socket: 'blue' },
        ],
      }),
      anchorAt(0),
    );

    const fills = [...shadow().querySelectorAll('.line > svg circle:first-child')].map((circle) =>
      circle.getAttribute('fill'),
    );
    expect(fills).toEqual(['#b060ff', '#ff3a3a', '#ffd100', '#3a7aff']);
    expect(shadow().querySelectorAll('.line')[0]?.textContent).toBe('多彩插槽：朴素龙眼石');
  });

  it('当行为多色行时各段应按自身颜色渲染且拼接等于 text', () => {
    createRenderer(document).show(
      payload({
        lines: [
          {
            text: '职业：战士、死亡骑士',
            color: '#ffffff',
            parts: [
              { text: '职业：' },
              { text: '战士', color: '#c79c6e' },
              { text: '、' },
              { text: '死亡骑士', color: '#c41f3b' },
            ],
          },
        ],
      }),
      anchorAt(0),
    );

    const spans = [...shadow().querySelectorAll<HTMLSpanElement>('.line > span')];
    expect(spans.map((span) => span.textContent).join('')).toBe('职业：战士、死亡骑士');
    expect(spans[1]?.style.color).toBe('rgb(199, 156, 110)');
    expect(spans[3]?.style.color).toBe('rgb(196, 31, 59)');
    expect(spans[0]?.style.color).toBe('');
  });

  it('当行带灰色小字后缀时应把后缀拆成弱化样式', () => {
    createRenderer(document).show(
      payload({
        lines: [
          {
            text: '装备：使你的暴击等级提高 114 点。（2.48% @ 等级 80）',
            color: '#1eff00',
            small: '（2.48% @ 等级 80）',
          },
        ],
      }),
      anchorAt(0),
    );

    const row = shadow().querySelector('.line') as HTMLDivElement;
    expect(row.firstChild?.textContent).toBe('装备：使你的暴击等级提高 114 点。');
    const small = row.querySelector('.small') as HTMLSpanElement;
    expect(small.textContent).toBe('（2.48% @ 等级 80）');
    expect(small.parentElement).toBe(row);
  });

  it('当行为空行时应渲染占位间距', () => {
    createRenderer(document).show(
      payload({ lines: [{ text: '' }, { text: '唯一' }] }),
      anchorAt(0),
    );

    expect(shadow().querySelector('div.gap')).not.toBeNull();
    expect(shadow().querySelectorAll('.line')).toHaveLength(1);
  });

  it('当带图标地址且锚点离左缘足够时 44px 头部图标应悬于卡片左侧', () => {
    createRenderer(document).show(payload(), anchorAt(300), ICON_URL);

    const img = shadow().querySelector('.tip.out > .head > img.icon') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe(ICON_URL);
    expect(img.getAttribute('width')).toBe('44');
    expect(img.getAttribute('alt')).toBe('');
  });

  it('当锚点贴近左缘时头部图标应内联在名字左侧且不外置', () => {
    createRenderer(document).show(payload(), anchorAt(10), ICON_URL);

    const img = shadow().querySelector('.tip:not(.out) > .head > img.icon') as HTMLImageElement;
    expect(img.getAttribute('src')).toBe(ICON_URL);
  });

  it('无图标地址时不渲染头部图标且清掉上一次的外置态', () => {
    const renderer = createRenderer(document);
    renderer.show(payload(), anchorAt(300), ICON_URL);
    expect(tip().classList.contains('out')).toBe(true);

    renderer.show(payload(), anchorAt(300));
    expect(tip().classList.contains('out')).toBe(false);
    expect(shadow().querySelector('img')).toBeNull();
  });

  it('恶意文本按纯文本渲染，绝不生成元素', () => {
    createRenderer(document).show(
      payload({
        nameZh: '<img src=x onerror=alert(1)>',
        lines: [
          { text: '<script>alert(2)</script>' },
          {
            text: '职业：<img src=x onerror=alert(3)>',
            parts: [{ text: '职业：' }, { text: '<img src=x onerror=alert(3)>' }],
          },
          { text: '伤害<b>x</b>', right: '<b>x</b>' },
          { text: '装备：y<i>小字</i>', small: '<i>小字</i>' },
          { text: '卖价：<u>1</u>', copper: 123 },
        ],
      }),
      anchorAt(0),
    );

    const root = shadow();
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('script')).toBeNull();
    expect(root.querySelector('b, i, u')).toBeNull();
    expect(root.querySelector('.name')?.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(root.querySelector('.r')?.textContent).toBe('<b>x</b>');
    expect(root.querySelector('.small')?.textContent).toBe('<i>小字</i>');
  });

  it('hide 隐藏但不销毁单例', () => {
    const anchor = document.createElement('a');
    document.body.append(anchor);

    const renderer = createRenderer(document);
    renderer.show(payload(), anchor);
    renderer.hide();

    expect((shadow().querySelector('.tip') as HTMLDivElement).hidden).toBe(true);
    expect(document.querySelectorAll(`#${TOOLTIP_HOST_ID}`)).toHaveLength(1);
  });
});
