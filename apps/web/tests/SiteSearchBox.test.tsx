import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SiteSearchBox } from '../src/components/SiteSearchBox';
import { LocaleProvider } from '../src/lib/i18n';

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderBox(entry = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <SiteSearchBox />
          <Routes>
            <Route path="/item/:id" element={<LocationProbe />} />
            <Route path="/npc/:id" element={<LocationProbe />} />
            <Route path="/object/:id" element={<LocationProbe />} />
            <Route path="/zone/:id" element={<LocationProbe />} />
            <Route path="/search" element={<LocationProbe />} />
          </Routes>
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SUGGESTIONS = {
  suggestions: [
    {
      entityType: 'item',
      entityId: 49623,
      nameZh: '影之哀伤',
      nameEn: 'Shadowmourne',
      subTextZh: '双手斧',
      icon: 'inv_axe_113',
      quality: 5,
      itemLevel: 284,
      reqLevel: 80,
    },
    {
      entityType: 'npc',
      entityId: 30641,
      nameZh: '影之哀伤的守护者',
      nameEn: '',
      subTextZh: '人形生物',
      icon: '',
      quality: -1,
      itemLevel: 0,
      reqLevel: 0,
    },
  ],
};

function stubSuggest(): { urls: string[] } {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      urls.push(String(url));
      return { ok: true, json: async () => SUGGESTIONS } as unknown as Response;
    }),
  );
  return { urls };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SiteSearchBox 联想', () => {
  it('当输入关键词时应防抖后展示联想，↑↓ 选择后 Enter 直达实体页', async () => {
    const { urls } = stubSuggest();

    renderBox();
    const input = screen.getByRole('searchbox', { name: '全站搜索' });

    fireEvent.change(input, { target: { value: '影之' } });
    expect(urls).toEqual([]);
    expect(input.getAttribute('aria-expanded')).toBe('false');

    await screen.findByRole('listbox', { name: '搜索联想' });
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);
    const first = options[0];
    const second = options[1];
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(urls[0]).toContain('/api/v1/search/suggest?q=%E5%BD%B1%E4%B9%8B');
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(first?.textContent).toContain('影之哀伤');
    expect(first?.textContent).toContain('Shadowmourne');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(first?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(second?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(first?.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.submit(input.closest('form') as HTMLFormElement);

    expect(screen.getByTestId('location').textContent).toBe('/item/49623');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('当点击联想项时应直达对应实体页', async () => {
    stubSuggest();

    renderBox();
    const input = screen.getByRole('searchbox', { name: '全站搜索' });
    fireEvent.change(input, { target: { value: '影之' } });

    const npc = await screen.findByRole('option', { name: /影之哀伤的守护者/ });
    fireEvent.click(npc);

    expect(screen.getByTestId('location').textContent).toBe('/npc/30641');
  });

  it('当联想命中为物体 / 区域时应直达对应实体页', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          ({
            ok: true,
            json: async () => ({
              suggestions: [
                {
                  entityType: 'object',
                  entityId: 1731,
                  nameZh: '牢狱大门',
                  nameEn: 'Doodad',
                  subTextZh: '',
                  icon: '',
                  quality: -1,
                  itemLevel: 0,
                  reqLevel: 0,
                },
                {
                  entityType: 'zone',
                  entityId: 1519,
                  nameZh: '艾尔文森林',
                  nameEn: 'Elwynn Forest',
                  subTextZh: '',
                  icon: '',
                  quality: -1,
                  itemLevel: 0,
                  reqLevel: 0,
                },
              ],
            }),
          }) as unknown as Response,
      ),
    );

    renderBox();
    const input = screen.getByRole('searchbox', { name: '全站搜索' });
    fireEvent.change(input, { target: { value: '艾尔文' } });

    fireEvent.click(await screen.findByRole('option', { name: /艾尔文森林/ }));

    expect(screen.getByTestId('location').textContent).toBe('/zone/1519');
  });

  it('当按 Esc 时应收起联想且不改变 URL', async () => {
    stubSuggest();

    renderBox();
    const input = screen.getByRole('searchbox', { name: '全站搜索' });
    fireEvent.change(input, { target: { value: '影之' } });
    await screen.findByRole('listbox', { name: '搜索联想' });

    fireEvent.keyDown(input, { key: 'Escape' });

    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.queryByTestId('location')).toBeNull();
  });

  it('当未选中联想项提交时应仍跳转搜索结果页', async () => {
    stubSuggest();

    renderBox();
    const input = screen.getByRole('searchbox', { name: '全站搜索' });
    fireEvent.change(input, { target: { value: '影之' } });
    await screen.findByRole('listbox', { name: '搜索联想' });

    fireEvent.submit(input.closest('form') as HTMLFormElement);

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe(
        `/search?${new URLSearchParams({ q: '影之' })}`,
      ),
    );
  });

  it('当联想为空时不应渲染下拉', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => ({ ok: true, json: async () => ({ suggestions: [] }) }) as unknown as Response,
      ),
    );

    renderBox();
    const input = screen.getByRole('searchbox', { name: '全站搜索' });
    fireEvent.change(input, { target: { value: '无命中' } });

    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });
});
