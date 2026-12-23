import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ZoneListPage } from '../src/features/zones/pages/ZoneListPage';
import { LocaleProvider } from '../src/lib/i18n';

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderList(entry = '/zones') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <Routes>
            <Route path="/zones" element={<ZoneListPage />} />
          </Routes>
          <LocationProbe />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_ZONES = [
  {
    id: 4812,
    nameZh: '冰冠堡垒',
    nameEn: 'Icecrown Citadel',
    parentId: null,
    mapId: 631,
    zoneType: 'raid',
    continentId: null,
    minLevel: 80,
    maxLevel: 83,
    floorCount: 8,
    expansion: 2,
    disabled: true,
  },
  {
    id: 1519,
    nameZh: '艾尔文森林',
    nameEn: 'Elwynn Forest',
    parentId: null,
    mapId: 0,
    zoneType: 'outdoor',
    continentId: 0,
    minLevel: 1,
    maxLevel: 10,
    floorCount: 0,
    expansion: 0,
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ZoneListPage', () => {
  it('当接口返回区域列表时应渲染表格行并把 URL 筛选透传给接口', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        urls.push(String(url));
        return {
          ok: true,
          status: 200,
          json: async () => ({ total: 2, page: 1, pageSize: 20, items: SAMPLE_ZONES }),
        } as unknown as Response;
      }),
    );

    renderList('/zones?type=raid&topOnly=1');

    const raidLink = await screen.findByRole('link', { name: /冰冠堡垒/ });
    expect(raidLink.getAttribute('href')).toBe('/zone/4812');
    expect(screen.getByText('共 2 个区域（第 1 / 1 页）')).toBeTruthy();
    expect(screen.getByText('#4812')).toBeTruthy();
    expect(document.title).toBe('区域 - WLK 数据库 · WotLK DB');

    const table = screen.getByRole('table');
    const raidRow = within(table).getByRole('row', { name: /冰冠堡垒/ });
    expect(within(raidRow).getByText('团队副本')).toBeTruthy();
    expect(within(raidRow).getByText('80 - 83')).toBeTruthy();
    expect(within(raidRow).getByText('巫妖王之怒')).toBeTruthy();
    // 运营禁用的区域仍在列表中，但名称旁打「未开放」徽章
    expect(within(raidRow).getByText('未开放')).toBeTruthy();

    const outdoorRow = within(table).getByRole('row', { name: /艾尔文森林/ });
    expect(within(outdoorRow).getByText('户外区域')).toBeTruthy();
    expect(within(outdoorRow).getByText('1 - 10')).toBeTruthy();
    expect(within(outdoorRow).getByText('经典旧世')).toBeTruthy();
    expect(within(outdoorRow).queryByText('未开放')).toBeNull();

    // 筛选栏下拉与表格单元格同名，确认筛选栏独立渲染
    expect(screen.getByRole('option', { name: '团队副本' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '巫妖王之怒' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: '仅顶级区域' })).toHaveProperty('checked', true);

    expect(urls[0]).toContain('/api/v1/zones?');
    expect(urls[0]).toContain('type=raid');
    expect(urls[0]).toContain('topOnly=true');
  });

  it('当切换类型 / 资料片 / 仅顶级区域时应同步到 URL 并重新请求', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        urls.push(String(url));
        return {
          ok: true,
          status: 200,
          json: async () => ({ total: 0, page: 1, pageSize: 20, items: [] }),
        } as unknown as Response;
      }),
    );

    renderList('/zones');

    expect(await screen.findByText('没有符合条件的区域。')).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox', { name: '类型' }), {
      target: { value: 'dungeon' },
    });
    expect(screen.getByTestId('location')).toHaveProperty('textContent', '/zones?type=dungeon');

    fireEvent.change(screen.getByRole('combobox', { name: '资料片' }), {
      target: { value: '2' },
    });
    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/zones?type=dungeon&expansion=2',
    );

    fireEvent.click(screen.getByRole('checkbox', { name: '仅顶级区域' }));
    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/zones?type=dungeon&expansion=2&topOnly=1',
    );

    expect(urls.some((href) => href.includes('type=dungeon'))).toBe(true);
    expect(urls.some((href) => href.includes('expansion=2'))).toBe(true);
    expect(urls.some((href) => href.includes('topOnly=true'))).toBe(true);
  });

  it('当没有匹配区域时应显示空态提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ total: 0, page: 1, pageSize: 20, items: [] }),
      })),
    );

    renderList('/zones?q=不存在的区域');

    expect(await screen.findByText('没有符合条件的区域。')).toBeTruthy();
  });

  it('当接口异常时应显示明确错误提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderList('/zones');

    expect(await screen.findByText(/区域列表加载失败/)).toBeTruthy();
  });
});
