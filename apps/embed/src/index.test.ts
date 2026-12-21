import type { TooltipPayload } from '@acore-wowdb/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type EmbedApi, bootstrap } from './index.js';
import { TOOLTIP_HOST_ID } from './renderer.js';
import type { EmbedOptions } from './types.js';

const BASE = 'https://db.example.com';
const SCRIPT_SRC = `${BASE}/embed/power.js`;

const PAYLOAD: TooltipPayload = {
  key: 'item:49623',
  entityType: 'item',
  id: 49623,
  nameZh: '影之哀伤',
  nameEn: 'Shadowmourne',
  quality: 6,
  icon: 'inv_axe',
  lines: [{ text: '双手斧' }],
};

function options(overrides: Partial<EmbedOptions> = {}): EmbedOptions {
  return { colorLinks: false, iconizeLinks: false, renameLinks: false, ...overrides };
}

function link(attrs: Record<string, string>, text = '旧名字'): HTMLAnchorElement {
  const anchor = document.createElement('a');
  for (const [name, value] of Object.entries(attrs)) anchor.setAttribute(name, value);
  anchor.textContent = text;
  document.body.append(anchor);
  return anchor;
}

function jsonResponse(data: unknown): Response {
  return { ok: true, json: async () => data } as unknown as Response;
}

function stubFetch(handler: (url: string) => unknown): { urls: string[]; fetchImpl: typeof fetch } {
  const urls: string[] = [];
  const fetchImpl = vi.fn(async (url: string) => {
    urls.push(url);
    return jsonResponse(handler(url));
  }) as unknown as typeof fetch;
  return { urls, fetchImpl };
}

function hover(anchor: HTMLElement): void {
  anchor.dispatchEvent(new MouseEvent('pointerover', { bubbles: true }));
}

let api: EmbedApi | undefined;

beforeEach(() => {
  document.body.replaceChildren();
  vi.useFakeTimers();
});

afterEach(() => {
  api?.destroy();
  api = undefined;
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('bootstrap', () => {
  it('开启 colorLinks 时微批请求并按品质着色', async () => {
    const { urls, fetchImpl } = stubFetch(() => [
      { key: 'item:49623', nameZh: '影之哀伤', quality: 6, icon: '' },
    ]);
    const anchor = link({ href: `${BASE}/item/49623` });

    api = bootstrap(options({ colorLinks: true }), SCRIPT_SRC, document, fetchImpl);
    await vi.advanceTimersByTimeAsync(50);

    expect(urls).toEqual([`${BASE}/api/v1/tooltip/batch?keys=item:49623`]);
    expect(anchor.getAttribute('data-wowdb-colored')).toBe('1');
    expect(anchor.style.color).not.toBe('');
  });

  it('开启 iconizeLinks / renameLinks 时插图标并改名，重复扫描保持幂等', async () => {
    const { fetchImpl } = stubFetch(() => [
      { key: 'item:49623', nameZh: '影之哀伤', quality: 4, icon: 'inv_axe' },
    ]);
    const anchor = link({ href: `${BASE}/item/49623` });

    api = bootstrap(
      options({
        iconizeLinks: true,
        renameLinks: true,
        iconBaseUrl: 'https://cdn.example.com/wowdb/',
      }),
      SCRIPT_SRC,
      document,
      fetchImpl,
    );
    await vi.advanceTimersByTimeAsync(50);

    expect(anchor.querySelector('img')?.getAttribute('src')).toBe(
      'https://cdn.example.com/wowdb/inv_axe.webp',
    );
    expect(anchor.textContent).toBe('影之哀伤');

    api.refreshLinks();
    await vi.advanceTimersByTimeAsync(50);
    expect(anchor.querySelectorAll('img')).toHaveLength(1);
  });

  it('悬停 120ms 防抖后请求单条 Tooltip 并渲染', async () => {
    const { urls, fetchImpl } = stubFetch(() => PAYLOAD);
    const anchor = link({ href: `${BASE}/item/49623`, 'data-wowdb': 'item=49623&ench=3789' });

    api = bootstrap(options(), SCRIPT_SRC, document, fetchImpl);
    hover(anchor);

    await vi.advanceTimersByTimeAsync(119);
    expect(urls).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(0);

    expect(urls).toEqual([`${BASE}/api/v1/tooltip/item/49623?ench=3789`]);
    const host = document.getElementById(TOOLTIP_HOST_ID);
    expect(host?.shadowRoot?.querySelector('.name')?.textContent).toBe('影之哀伤');
  });

  it('请求失败时静默降级，不渲染也不抛错', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    const anchor = link({ href: `${BASE}/item/49623` });

    api = bootstrap(options(), SCRIPT_SRC, document, fetchImpl);
    hover(anchor);
    await vi.advanceTimersByTimeAsync(200);

    expect(document.getElementById(TOOLTIP_HOST_ID)).toBeNull();
  });

  it('响应形状不符契约时静默降级，不渲染也不向宿主抛错', async () => {
    // 接入方的 API 拦截 / 反向代理可能把 tooltip 请求改写成通用列表响应（ranking 实测踩过）
    const { urls, fetchImpl } = stubFetch(() => ({ success: true, count: 0, data: [] }));
    const anchor = link({ href: `${BASE}/item/49623` });
    const rejections: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);

    api = bootstrap(options(), SCRIPT_SRC, document, fetchImpl);
    hover(anchor);
    await vi.advanceTimersByTimeAsync(200);
    // 切回真实计时并跨一个宏任务，让 Node 把可能存在的 unhandledRejection 发出来
    vi.useRealTimers();
    await new Promise((resolve) => setTimeout(resolve, 0));
    process.off('unhandledRejection', onUnhandled);

    expect(urls).toEqual([`${BASE}/api/v1/tooltip/item/49623`]);
    expect(rejections).toEqual([]);
    expect(document.getElementById(TOOLTIP_HOST_ID)).toBeNull();
  });

  it('destroy 后不再响应悬停', async () => {
    const { urls, fetchImpl } = stubFetch(() => PAYLOAD);
    const anchor = link({ href: `${BASE}/item/49623` });

    api = bootstrap(options(), SCRIPT_SRC, document, fetchImpl);
    api.destroy();
    api = undefined;

    hover(anchor);
    await vi.advanceTimersByTimeAsync(200);
    expect(urls).toEqual([]);
  });

  it('data-wowdb="off" 的链接全程不接入：不进批量增强、不打标、悬停不请求', async () => {
    const { urls, fetchImpl } = stubFetch(() => [
      { key: 'item:49623', nameZh: '影之哀伤', quality: 6, icon: 'inv_axe' },
    ]);
    const anchor = link({ href: `${BASE}/item/49623`, 'data-wowdb': 'off' });

    api = bootstrap(
      options({
        colorLinks: true,
        iconizeLinks: true,
        iconBaseUrl: 'https://cdn.example.com/wowdb/',
      }),
      SCRIPT_SRC,
      document,
      fetchImpl,
    );
    await vi.advanceTimersByTimeAsync(50);
    expect(anchor.hasAttribute('data-wowdb-key')).toBe(false);
    expect(anchor.getAttribute('data-wowdb-colored')).toBeNull();
    expect(anchor.querySelector('img')).toBeNull();

    hover(anchor);
    await vi.advanceTimersByTimeAsync(200);
    expect(urls).toEqual([]);
    expect(document.getElementById(TOOLTIP_HOST_ID)).toBeNull();
  });

  it('浮窗头部图标应优先取载荷 iconUrl，宿主零配置也出图', async () => {
    const iconUrl = 'https://assets.example.test/wowdb/icons/inv_axe.webp';
    const { fetchImpl } = stubFetch(() => ({ ...PAYLOAD, iconUrl }));
    const anchor = link({ href: `${BASE}/item/49623` });

    api = bootstrap(options(), SCRIPT_SRC, document, fetchImpl);
    hover(anchor);
    await vi.advanceTimersByTimeAsync(200);

    expect(
      document
        .getElementById(TOOLTIP_HOST_ID)
        ?.shadowRoot?.querySelector('.tip img.icon')
        ?.getAttribute('src'),
    ).toBe(iconUrl);
  });

  it('载荷无 iconUrl 时头部图标应回退宿主 iconBaseUrl（旧服务端兼容）', async () => {
    const { fetchImpl } = stubFetch(() => ({ ...PAYLOAD, iconUrl: 'javascript:alert(1)' }));
    const anchor = link({ href: `${BASE}/item/49623` });

    api = bootstrap(
      options({ iconBaseUrl: 'https://cdn.example.com/wowdb/icons' }),
      SCRIPT_SRC,
      document,
      fetchImpl,
    );
    hover(anchor);
    await vi.advanceTimersByTimeAsync(200);

    expect(
      document
        .getElementById(TOOLTIP_HOST_ID)
        ?.shadowRoot?.querySelector('.tip img.icon')
        ?.getAttribute('src'),
    ).toBe('https://cdn.example.com/wowdb/icons/inv_axe.webp');
  });
});
