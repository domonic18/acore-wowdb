import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SearchPage } from '../src/features/search/pages/SearchPage';

function renderPage(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <SearchPage />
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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SearchPage', () => {
  it('有结果时渲染命中列表', async () => {
    const urls = stubFetch({
      total: 1,
      page: 1,
      pageSize: 20,
      items: [
        {
          entityType: 'item',
          entityId: 49623,
          nameZh: '影之哀伤',
          nameEn: 'Shadowmourne',
          subTextZh: '双手斧',
          icon: 'inv_axe',
          quality: 6,
          itemLevel: 284,
          reqLevel: 80,
        },
      ],
    });

    renderPage('/search?q=影之哀伤');

    expect(await screen.findByText('影之哀伤')).toBeTruthy();
    expect(screen.getByText('284')).toBeTruthy();
    expect(urls[0]).toContain('/api/v1/search?q=%E5%BD%B1%E4%B9%8B%E5%93%80%E4%BC%A4');
  });

  it('当命中 NPC 时应渲染指向 NPC 详情的链接', async () => {
    stubFetch({
      total: 1,
      page: 1,
      pageSize: 20,
      items: [
        {
          entityType: 'npc',
          entityId: 30641,
          nameZh: '辛达苟萨',
          nameEn: 'Sindragosa',
          subTextZh: '冰霜女王',
          icon: '',
          quality: -1,
          itemLevel: 0,
          reqLevel: 0,
        },
      ],
    });

    renderPage('/search?q=辛达苟萨');

    const link = await screen.findByRole('link', { name: /辛达苟萨/ });
    expect(link.getAttribute('href')).toBe('/npc/30641');
    expect(screen.getByText('NPC')).toBeTruthy();
    expect(screen.getByText('冰霜女王')).toBeTruthy();
  });

  it('接口失败时给出明确错误提示，而不是空白页', async () => {
    stubFetch({}, false);

    renderPage('/search?q=foo');

    expect(await screen.findByText(/搜索请求失败/)).toBeTruthy();
  });

  it('无关键词时不发起请求', () => {
    const urls = stubFetch({ total: 0, page: 1, pageSize: 20, items: [] });

    renderPage('/search');

    expect(screen.getByText('请输入关键词开始搜索。')).toBeTruthy();
    expect(urls).toEqual([]);
  });
});
