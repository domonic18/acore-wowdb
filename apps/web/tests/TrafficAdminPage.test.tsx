import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TrafficExport } from '@acore-wowdb/shared';

import { TrafficAdminPage } from '../src/features/traffic/pages/TrafficAdminPage';
import { TRAFFIC_TOKEN_STORAGE_KEY } from '../src/features/traffic/token';
import { LocaleProvider } from '../src/lib/i18n';

const TOKEN = 'secret-traffic-token';

const PAYLOAD: TrafficExport = {
  version: 1,
  service: 'acore-wowdb',
  generatedAt: '2026-12-18T03:05:00.000Z',
  range: { from: '2026-12-17T03:00:00.000Z', to: '2026-12-18T03:00:00.000Z' },
  hours: [],
  days: [],
  business: {
    hours: [
      {
        hour: '2026-12-18T01:00:00.000Z',
        partial: false,
        pv: 300,
        pages: [
          { page: '/item/19019', pv: 200 },
          { page: '/items', pv: 100 },
        ],
        features: [
          { feature: 'item', pv: 250 },
          { feature: 'search', pv: 30 },
        ],
        terms: [
          { term: '灰烬使者', pv: 3, emptyPv: 1 },
          { term: 'Thunderfury', pv: 2, emptyPv: 0 },
        ],
      },
      {
        hour: '2026-12-18T02:00:00.000Z',
        partial: true,
        pv: 50,
        pages: [{ page: '/npc/25', pv: 50 }],
        features: [{ feature: 'npc', pv: 50 }],
        terms: [],
      },
    ],
    days: [
      { day: '2026-12-17', pv: 120, uv: 40 },
      { day: '2026-12-18', pv: 350, uv: 45 },
    ],
  },
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LocaleProvider>
          <TrafficAdminPage />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function stubFetch(status: number, body: unknown = PAYLOAD) {
  const fetchMock = vi.fn(async (_input: unknown, _init?: RequestInit) => {
    return { ok: status < 400, status, json: async () => body } as unknown as Response;
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function statValue(label: string): string {
  return screen.getByText(label).nextElementSibling?.textContent ?? '';
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TrafficAdminPage 令牌门禁', () => {
  it('当没有令牌时应只渲染门禁且不发请求', () => {
    const fetchMock = stubFetch(200);

    renderPage();

    expect(document.title).toContain('访问统计');
    expect(screen.getByRole('heading', { level: 1, name: '访问统计' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '输入导出令牌' })).toBeTruthy();
    expect(screen.getByLabelText('导出令牌')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('当提交令牌时应携带 Bearer 头请求导出端点并保存到会话存储', async () => {
    const fetchMock = stubFetch(200);

    renderPage();
    fireEvent.change(screen.getByLabelText('导出令牌'), { target: { value: `  ${TOKEN}  ` } });
    fireEvent.click(screen.getByRole('button', { name: '验证并查看' }));

    expect(await screen.findByText('热门页面')).toBeTruthy();
    expect(sessionStorage.getItem(TRAFFIC_TOKEN_STORAGE_KEY)).toBe(TOKEN);

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toContain('/api/internal/traffic?from=');
    expect(String(url)).toMatch(/to=\d{4}-\d{2}-\d{2}T\d{2}%3A00%3A00\.000Z/);
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${TOKEN}`);
  });
});

describe('TrafficAdminPage 业务统计展示', () => {
  beforeEach(() => {
    sessionStorage.setItem(TRAFFIC_TOKEN_STORAGE_KEY, TOKEN);
  });

  it('当载荷正常时应渲染业务汇总、热门页面、功能使用、搜索词与每日访问', async () => {
    stubFetch(200);

    renderPage();

    expect(await screen.findByText('热门页面')).toBeTruthy();
    // 总 PV 300 + 50 = 350；日 UV 40 + 45 = 85；搜索 3 + 2 = 5，无结果 1；最新日 PV / UV = 350 / 45
    expect(statValue('页面访问（PV）')).toBe('350');
    expect(statValue('日 UV 合计')).toBe('85');
    expect(statValue('搜索次数')).toBe('5');
    expect(statValue('无结果搜索')).toBe('1');
    expect(statValue('最新日 PV / UV')).toBe('350 / 45');

    const rows = screen.getAllByRole('row').map((row) => row.textContent ?? '');
    // 热门页面跨小时合并：/item/19019 200、/items 100、/npc/25 50
    expect(rows.some((text) => text.includes('/item/19019') && text.includes('200'))).toBe(true);
    expect(rows.some((text) => text.includes('/items') && text.includes('100'))).toBe(true);
    expect(rows.some((text) => text.includes('/npc/25') && text.includes('50'))).toBe(true);
    // 功能使用：实体类型映射为业务大类名，search 映射为「搜索」
    expect(rows.some((text) => text.includes('物品') && text.includes('250'))).toBe(true);
    expect(rows.some((text) => text.includes('NPC') && text.includes('50'))).toBe(true);
    expect(rows.some((text) => text.includes('搜索') && text.includes('30'))).toBe(true);
    // 搜索词原始文本 + 次数 + 无结果次数
    expect(
      rows.some((text) => text.includes('灰烬使者') && text.includes('3') && text.includes('1')),
    ).toBe(true);
    expect(rows.some((text) => text.includes('Thunderfury') && text.includes('2'))).toBe(true);

    expect(screen.getByText('每日访问（北京时间）')).toBeTruthy();
    expect(screen.getByText('2026-12-17')).toBeTruthy();
    expect(screen.getByText('2026-12-18')).toBeTruthy();

    const chart = screen.getByRole('img', { name: '每小时页面访问' });
    const bars = chart.querySelectorAll('[title]');
    // 区间宽度 24 小时 = 24 个整点桶，末桶是计数中的当前小时
    expect(bars.length).toBe(24);
    const titles = Array.from(bars).map((bar) => bar.getAttribute('title') ?? '');
    expect(titles.some((title) => title.includes('PV 300'))).toBe(true);
    expect(titles.some((title) => title.includes('计数中'))).toBe(true);
  });

  it('当切换时间范围时应以新区间重新请求', async () => {
    const fetchMock = stubFetch(200);

    renderPage();
    await screen.findByText('热门页面');

    fireEvent.click(screen.getByRole('button', { name: '7 天' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    const [secondUrl] = fetchMock.mock.calls[1] as [URL];
    const from = Date.parse(new URL(secondUrl).searchParams.get('from') ?? '');
    const to = Date.parse(new URL(secondUrl).searchParams.get('to') ?? '');
    expect(to - from).toBe(7 * 24 * 3600 * 1000);
  });

  it('当服务端返回 404 时应提示导出功能未开启', async () => {
    stubFetch(404, { error: { code: 'NOT_FOUND', message: '资源不存在' } });

    renderPage();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('导出功能未开启')).toBeTruthy();
  });

  it('当服务端返回 401 时应清除令牌并回到门禁提示令牌无效', async () => {
    stubFetch(401, { error: { code: 'UNAUTHORIZED', message: '令牌无效' } });

    renderPage();

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('令牌无效，请重新输入')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '输入导出令牌' })).toBeTruthy();
    expect(sessionStorage.getItem(TRAFFIC_TOKEN_STORAGE_KEY)).toBeNull();
  });

  it('当服务端返回 503 时应提示加载失败并可重试', async () => {
    const fetchMock = stubFetch(503, { error: { code: 'SERVICE_UNAVAILABLE', message: 'x' } });

    renderPage();

    expect(await screen.findByText('统计数据加载失败')).toBeTruthy();
    const before = fetchMock.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /重试/ }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(before);
    });
  });

  it('当区间内无业务数据时应显示空态', async () => {
    stubFetch(200, { ...PAYLOAD, business: { hours: [], days: [] } });

    renderPage();

    expect(await screen.findByText('区间内没有数据')).toBeTruthy();
  });

  it('当旧载荷缺少 business 段时应按空数据处理而不崩溃', async () => {
    const { business: _omitted, ...legacy } = PAYLOAD;
    stubFetch(200, legacy);

    renderPage();

    expect(await screen.findByText('区间内没有数据')).toBeTruthy();
  });

  it('当点击退出时应清除令牌并回到门禁', async () => {
    stubFetch(200);

    renderPage();
    await screen.findByText('热门页面');
    fireEvent.click(screen.getByRole('button', { name: /退出/ }));

    expect(screen.getByRole('heading', { name: '输入导出令牌' })).toBeTruthy();
    expect(sessionStorage.getItem(TRAFFIC_TOKEN_STORAGE_KEY)).toBeNull();
  });
});
