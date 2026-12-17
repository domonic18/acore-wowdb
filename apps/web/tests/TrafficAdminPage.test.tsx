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
  hours: [
    {
      hour: '2026-12-18T01:00:00.000Z',
      partial: false,
      rows: [
        { kind: 'page', route: 'item', status: 2, bot: false, pv: 300 },
        { kind: 'page', route: 'item', status: 4, bot: true, pv: 10 },
        { kind: 'api', route: 'items', status: 2, bot: false, pv: 90 },
      ],
    },
    {
      hour: '2026-12-18T02:00:00.000Z',
      partial: true,
      rows: [{ kind: 'tooltip', route: 'item', status: 2, bot: false, pv: 50 }],
    },
  ],
  days: [
    { day: '2026-12-18', kind: 'page', route: '*', bot: false, uv: 45 },
    { day: '2026-12-18', kind: 'page', route: '*', bot: true, uv: 7 },
  ],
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

// 汇总卡与表格会出现相同数字（如 2xx = 440），按标签取相邻的值节点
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

    expect(await screen.findByText('热门路由')).toBeTruthy();
    expect(sessionStorage.getItem(TRAFFIC_TOKEN_STORAGE_KEY)).toBe(TOKEN);

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toContain('/api/internal/traffic?from=');
    expect(String(url)).toMatch(/to=\d{4}-\d{2}-\d{2}T\d{2}%3A00%3A00\.000Z/);
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe(`Bearer ${TOKEN}`);
  });
});

describe('TrafficAdminPage 统计展示', () => {
  beforeEach(() => {
    sessionStorage.setItem(TRAFFIC_TOKEN_STORAGE_KEY, TOKEN);
  });

  it('当载荷正常时应渲染汇总、类别表、路由表与每小时柱状图', async () => {
    stubFetch(200);

    renderPage();

    expect(await screen.findByText('按类别')).toBeTruthy();
    // 总请求 300 + 10 + 90 + 50 = 450，真人 440，爬虫 10
    expect(statValue('请求总数')).toBe('450');
    expect(statValue('真人请求')).toBe('440');
    expect(statValue('爬虫请求')).toBe('10');
    expect(statValue('爬虫占比')).toBe('2.2%');
    expect(statValue('日 UV 合计（真人）')).toBe('45');

    const kindRows = screen.getAllByRole('row').map((row) => row.textContent ?? '');
    expect(kindRows.some((text) => text.includes('页面') && text.includes('310'))).toBe(true);
    expect(kindRows.some((text) => text.includes('接口') && text.includes('90'))).toBe(true);
    expect(kindRows.some((text) => text.includes('浮窗') && text.includes('50'))).toBe(true);

    // 页面与浮窗都落在 item 路由 → 两行 /item
    expect(screen.getAllByText('/item')).toHaveLength(2);
    expect(screen.getByText('/items')).toBeTruthy();
    expect(screen.getByText('2xx')).toBeTruthy();
    expect(screen.getByText('4xx')).toBeTruthy();
    expect(screen.getByText('2026-12-18')).toBeTruthy();
    expect(screen.getByText('每日访客（UTC）')).toBeTruthy();

    const chart = screen.getByRole('img', { name: '每小时请求' });
    const bars = chart.querySelectorAll('[title]');
    // 区间宽度 24 小时 = 24 个整点桶，末桶是计数中的当前小时
    expect(bars.length).toBe(24);
    const titles = Array.from(bars).map((bar) => bar.getAttribute('title') ?? '');
    // 01:00 桶：真人 300 + 90，爬虫 10；02:00 桶计数中
    expect(titles.some((title) => title.includes('真人 390') && title.includes('爬虫 10'))).toBe(
      true,
    );
    expect(titles.some((title) => title.includes('计数中'))).toBe(true);
  });

  it('当切换时间范围时应以新区间重新请求', async () => {
    const fetchMock = stubFetch(200);

    renderPage();
    await screen.findByText('按类别');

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

  it('当区间内无数据时应显示空态', async () => {
    stubFetch(200, { ...PAYLOAD, hours: [], days: [] });

    renderPage();

    expect(await screen.findByText('区间内没有数据')).toBeTruthy();
  });

  it('当点击退出时应清除令牌并回到门禁', async () => {
    stubFetch(200);

    renderPage();
    await screen.findByText('按类别');
    fireEvent.click(screen.getByRole('button', { name: /退出/ }));

    expect(screen.getByRole('heading', { name: '输入导出令牌' })).toBeTruthy();
    expect(sessionStorage.getItem(TRAFFIC_TOKEN_STORAGE_KEY)).toBeNull();
  });
});
