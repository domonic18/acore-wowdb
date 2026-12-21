import { render, screen, within } from '@testing-library/react';
import type { TooltipPayload } from '@acore-wowdb/shared';
import { describe, expect, it, vi } from 'vitest';

const ASSET_BASE = 'https://assets.example.test/wowdb';

vi.mock('../src/lib/env', () => ({
  env: { apiBaseUrl: '/api/v1', assetBaseUrl: ASSET_BASE, appVersion: 'test' },
}));

const { TooltipCard } = await import('../src/components/tooltip/TooltipCard');

function makePayload(overrides: Partial<TooltipPayload> = {}): TooltipPayload {
  return {
    key: 'item:49623',
    entityType: 'item',
    id: 49623,
    nameZh: '影之哀伤',
    nameEn: 'Shadowmourne',
    quality: 5,
    icon: 'inv_axe_113',
    lines: [],
    ...overrides,
  };
}

describe('TooltipCard', () => {
  it('当行不带可选字段时应与纯文本渲染一致且不产生币图 / 插槽图标', () => {
    const { container } = render(
      <TooltipCard payload={makePayload({ lines: [{ text: '拾取后绑定', color: '#ffffff' }] })} />,
    );

    expect(screen.getByText('影之哀伤')).toBeTruthy();
    expect(screen.getByText('拾取后绑定')).toBeTruthy();
    expect(container.querySelector('svg')).toBeNull();
  });

  it('当行为金钱行时应按非零档渲染数字与金币图标且不显示文字金额', () => {
    const { container } = render(
      <TooltipCard
        payload={makePayload({
          lines: [{ text: '卖价：50金47银62铜', color: '#ffffff', copper: 504762 }],
        })}
      />,
    );

    const coins = container.querySelector('span[aria-hidden="true"]');
    expect(coins).not.toBeNull();
    expect(within(coins as HTMLElement).getByText('50')).toBeTruthy();
    expect(within(coins as HTMLElement).getByText('47')).toBeTruthy();
    expect(within(coins as HTMLElement).getByText('62')).toBeTruthy();
    expect(coins?.querySelectorAll('svg')).toHaveLength(3);
    expect(screen.getByText('卖价：')).toBeTruthy();
    expect(coins?.textContent).not.toContain('金');
  });

  it.each<[string, number, string[], number]>([
    ['3 金 50 银', 35000, ['3', '50'], 2],
    ['50 铜', 50, ['50'], 1],
  ])('当卖价为%s时应只出非零档位', (_label, copper, amounts, svgCount) => {
    const { container } = render(
      <TooltipCard
        payload={makePayload({ lines: [{ text: `卖价：${copper}`, color: '#ffffff', copper }] })}
      />,
    );

    const coins = container.querySelector('span[aria-hidden="true"]') as HTMLElement;
    for (const amount of amounts) expect(within(coins).getByText(amount)).toBeTruthy();
    expect(coins.querySelectorAll('svg')).toHaveLength(svgCount);
  });

  it('当行带右列时应两端对齐渲染左右两段', () => {
    render(
      <TooltipCard
        payload={makePayload({
          lines: [
            { text: '双手  斧', color: '#ffffff', right: '斧' },
            { text: '954 - 1592 伤害  速度 3.70', color: '#ffffff', right: '速度 3.70' },
          ],
        })}
      />,
    );

    expect(screen.getByText('双手')).toBeTruthy();
    expect(screen.getByText('斧').className).toContain('text-right');
    expect(screen.getByText('954 - 1592 伤害')).toBeTruthy();
    expect(screen.getByText('速度 3.70').className).toContain('text-right');
  });

  it('当行带插槽图标时应在行首渲染对应配色的 SVG', () => {
    const { container } = render(
      <TooltipCard
        payload={makePayload({
          lines: [
            { text: '多彩插槽：朴素龙眼石', color: '#9d9d9d', socket: 'meta' },
            { text: '红色插槽', color: '#9d9d9d', socket: 'red' },
          ],
        })}
      />,
    );

    expect(container.querySelector('svg circle[fill="#b060ff"]')).not.toBeNull();
    expect(container.querySelector('svg circle[fill="#ff3a3a"]')).not.toBeNull();
    expect(screen.getByText('多彩插槽：朴素龙眼石')).toBeTruthy();
  });

  it('当行为多色行时各段应按自身颜色渲染且拼接等于 text', () => {
    render(
      <TooltipCard
        payload={makePayload({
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
        })}
      />,
    );

    expect(screen.getByText('战士').style.color).toBe('rgb(199, 156, 110)');
    expect(screen.getByText('死亡骑士').style.color).toBe('rgb(196, 31, 59)');
    expect(screen.getByText('职业：').style.color).toBe('');
  });

  it('当行带灰色小字后缀时应把后缀拆成弱化样式', () => {
    render(
      <TooltipCard
        payload={makePayload({
          lines: [
            {
              text: '装备：使你的暴击等级提高 114 点。（2.48% @ 等级 80）',
              color: '#1eff00',
              small: '（2.48% @ 等级 80）',
            },
          ],
        })}
      />,
    );

    expect(screen.getByText('装备：使你的暴击等级提高 114 点。')).toBeTruthy();
    expect(screen.getByText('（2.48% @ 等级 80）').className).toContain('text-ink-muted');
  });

  it('当行为空行时应渲染占位间距', () => {
    const { container } = render(<TooltipCard payload={makePayload({ lines: [{ text: '' }] })} />);

    expect(container.querySelector('div[aria-hidden="true"].h-2')).not.toBeNull();
  });

  it('当图标外置时 44px 头部图标应悬于卡片左侧并取资产域地址', () => {
    const { container } = render(
      <TooltipCard
        payload={makePayload({ lines: [{ text: '唯一', color: '#ffffff' }] })}
        iconPlacement="outside"
      />,
    );

    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe(`${ASSET_BASE}/icons/inv_axe_113.webp`);
    expect(img?.getAttribute('width')).toBe('44');
    expect(img?.getAttribute('alt')).toBe('');
    expect(container.querySelector('.right-full img')).not.toBeNull();
  });

  it('当图标内联时头部图标应在卡片内部且卡片右侧无外置容器', () => {
    const { container } = render(
      <TooltipCard payload={makePayload()} layout="block" iconPlacement="inline" />,
    );

    expect(container.querySelector('.right-full')).toBeNull();
    expect(container.querySelector('img')?.getAttribute('width')).toBe('44');
  });

  it('当载荷无图标时不应渲染头部图标', () => {
    const { container } = render(
      <TooltipCard payload={makePayload({ icon: '' })} iconPlacement="outside" />,
    );

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.right-full')).toBeNull();
  });
});
