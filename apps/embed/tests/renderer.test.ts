import type { TooltipPayload } from '@acore-wowdb/shared';
import { beforeEach, describe, expect, it } from 'vitest';

import { TOOLTIP_HOST_ID, createRenderer } from '../src/renderer.js';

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
  });

  it('缩进与颜色按行应用', () => {
    const anchor = document.createElement('a');
    document.body.append(anchor);

    createRenderer(document).show(payload(), anchor);

    const second = shadow().querySelectorAll('.line')[1] as HTMLDivElement;
    expect(second.style.color).not.toBe('');
    expect(second.style.paddingLeft).toBe('10px');
  });

  it('恶意文本按纯文本渲染，绝不生成元素', () => {
    const anchor = document.createElement('a');
    document.body.append(anchor);

    createRenderer(document).show(
      payload({
        nameZh: '<img src=x onerror=alert(1)>',
        lines: [{ text: '<script>alert(2)</script>' }],
      }),
      anchor,
    );

    const root = shadow();
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('script')).toBeNull();
    expect(root.querySelector('.name')?.textContent).toBe('<img src=x onerror=alert(1)>');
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
