import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { HomePage } from '../src/features/home/pages/HomePage';
import { LocaleProvider } from '../src/lib/i18n';

// CI 在 workflow 级 env 注入了 VITE_ASSET_BASE_URL；测试里钉死空资产前缀，确保图标一律走首字母兜底
vi.mock('../src/lib/env', () => ({
  env: { apiBaseUrl: '/api/v1', assetBaseUrl: '', appVersion: 'test' },
}));

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <LocaleProvider>
          <HomePage />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function stubFetch(response: unknown, ok = true): string[] {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      urls.push(String(url));
      return { ok, json: async () => response } as unknown as Response;
    }),
  );
  return urls;
}

const SITE_META = {
  version: '0.1.0.123',
  buildSha: 'abc1234',
  buildTime: '2026-12-15T12:30:00Z',
  dataUpdatedAt: '2026-12-15T12:31:40Z',
  dataVersion: '20261215T120000Z-1ebfc0e',
  stats: {
    items: 46321,
    npcs: 30171,
    zones: 2307,
    objects: 21583,
    quests: 9470,
    spells: 50067,
    mounts: 514,
    itemSets: 509,
    achievements: 1817,
    factions: 401,
    skills: 150,
    events: 77,
    titles: 145,
    currencies: 27,
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HomePage', () => {
  it('当站点元信息可用时应渲染站名、大搜索框、分区入口与计数', async () => {
    const urls = stubFetch(SITE_META);

    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: /WLK 数据库/ })).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: '全站搜索' })).toBeTruthy();
    expect(await screen.findByText('46,321 条')).toBeTruthy();
    expect(screen.getByText('30,171 条')).toBeTruthy();
    expect(screen.getByText('2,307 条')).toBeTruthy();
    expect(screen.getByText('21,583 条')).toBeTruthy();
    expect(screen.getByText('9,470 条')).toBeTruthy();
    expect(screen.getByText('50,067 条')).toBeTruthy();
    expect(screen.getByText('514 条')).toBeTruthy();
    expect(screen.getByRole('link', { name: /物品/ }).getAttribute('href')).toBe('/items');
    expect(screen.getByRole('link', { name: /NPC/ }).getAttribute('href')).toBe('/npcs');
    expect(screen.getByRole('link', { name: /区域/ }).getAttribute('href')).toBe('/zones');
    expect(screen.getByRole('link', { name: /物体/ }).getAttribute('href')).toBe('/objects');
    expect(screen.getByRole('link', { name: /任务/ }).getAttribute('href')).toBe('/quests');
    expect(screen.getByRole('link', { name: /法术/ }).getAttribute('href')).toBe('/spells');
    expect(screen.getByRole('link', { name: /坐骑/ }).getAttribute('href')).toBe('/mounts');
    expect(screen.getByRole('link', { name: /套装/ }).getAttribute('href')).toBe('/item-sets');
    expect(screen.getByRole('link', { name: /成就/ }).getAttribute('href')).toBe('/achievements');
    expect(screen.getByRole('link', { name: /阵营/ }).getAttribute('href')).toBe('/factions');
    expect(screen.getByRole('link', { name: /专业/ }).getAttribute('href')).toBe('/skills');
    expect(screen.getByRole('link', { name: /事件/ }).getAttribute('href')).toBe('/events');
    expect(screen.getByRole('link', { name: /头衔/ }).getAttribute('href')).toBe('/titles');
    expect(screen.getByRole('link', { name: /货币/ }).getAttribute('href')).toBe('/currencies');
    expect(screen.getByText('509 条')).toBeTruthy();
    expect(screen.getByText('1,817 条')).toBeTruthy();
    expect(screen.getByText('27 条')).toBeTruthy();
    expect(urls[0]).toContain('/api/v1/site');
  });

  it('当所有资料库分区均已上线时应没有灰显的待上线入口', async () => {
    stubFetch(SITE_META);

    renderPage();

    await screen.findByText('46,321 条');
    expect(screen.queryByText('待上线')).toBeNull();
    expect(screen.queryByText('Coming soon')).toBeNull();
  });

  it('当站点元信息接口失败时仍应渲染搜索框与分区入口且不显示内部迭代状态', async () => {
    stubFetch({}, false);

    renderPage();

    expect(screen.getByRole('searchbox', { name: '全站搜索' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /物品/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: '影之哀伤' }).getAttribute('href')).toBe(
      `/search?${new URLSearchParams({ q: '影之哀伤' })}`,
    );
    expect(screen.queryByText('当前迭代状态')).toBeNull();
    expect(screen.queryByText(/docs\/plan/)).toBeNull();
  });

  it('当渲染分区卡时应带装饰性图标占位且不污染链接的可访问名称', async () => {
    stubFetch(SITE_META);

    renderPage();

    const link = await screen.findByRole('link', { name: /^物品\s*46,321 条/ });
    const icon = within(link).getByText('物');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.getAttribute('title')).toBe('inv_misc_bag_08');
    // 测试环境未配置资产前缀 → 每张卡都是首字母兜底色块
    const placeholders = document.querySelectorAll('a[href^="/"] [aria-hidden="true"][title]');
    expect(placeholders).toHaveLength(14);
  });

  it('当渲染首页时应把浏览器标题设为站名', () => {
    stubFetch(SITE_META);

    renderPage();

    expect(document.title).toBe('WLK 数据库 · WotLK DB');
  });

  it('当站点元信息可用时应渲染物品 / NPC / 法术 / 任务 / 区域五项统计条', async () => {
    stubFetch(SITE_META);

    const { container } = renderPage();
    expect(await screen.findByText('46,321')).toBeTruthy();

    const strip = container.querySelector('dl');
    expect(strip).not.toBeNull();
    expect(within(strip!).getByText('物品')).toBeTruthy();
    expect(within(strip!).getByText('NPC')).toBeTruthy();
    expect(within(strip!).getByText('法术')).toBeTruthy();
    expect(within(strip!).getByText('任务')).toBeTruthy();
    expect(within(strip!).getByText('区域')).toBeTruthy();
    expect(within(strip!).getByText('50,067')).toBeTruthy();
  });
});
