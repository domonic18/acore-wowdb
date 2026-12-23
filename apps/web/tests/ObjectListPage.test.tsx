import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ObjectListPage } from '../src/features/objects/pages/ObjectListPage';
import { LocaleProvider } from '../src/lib/i18n';

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderList(entry = '/objects') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <Routes>
            <Route path="/objects" element={<ObjectListPage />} />
          </Routes>
          <LocationProbe />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_OBJECTS = [
  {
    id: 1731,
    nameZh: '牢狱大门',
    nameEn: 'Doodad',
    objectType: 0,
    displayId: 0,
    reqSkillId: 0,
    reqSkillValue: 0,
    zoneId: null,
    cuFlags: 0,
  },
  {
    id: 179484,
    nameZh: '上锁的宝箱',
    nameEn: 'Locked Chest',
    objectType: 3,
    displayId: 0,
    reqSkillId: 242,
    reqSkillValue: 330,
    zoneId: 1377,
    cuFlags: 0,
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ObjectListPage', () => {
  it('当接口返回物体列表时应渲染表格行、技能与区域链接并把 URL 筛选透传给接口', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        urls.push(String(url));
        return {
          ok: true,
          status: 200,
          json: async () => ({ total: 2, page: 1, pageSize: 20, items: SAMPLE_OBJECTS }),
        } as unknown as Response;
      }),
    );

    renderList('/objects?type=3');

    const doorLink = await screen.findByRole('link', { name: /牢狱大门/ });
    expect(doorLink.getAttribute('href')).toBe('/object/1731');
    expect(screen.getByText('共 2 个物体（第 1 / 1 页）')).toBeTruthy();
    expect(screen.getByText('#1731')).toBeTruthy();
    expect(document.title).toBe('物体 - WLK 数据库 · WotLK DB');

    const table = screen.getByRole('table');
    const doorRow = within(table).getByRole('row', { name: /牢狱大门/ });
    expect(within(doorRow).getByText('门')).toBeTruthy();
    expect(within(doorRow).getAllByText('—')).toHaveLength(2);

    const chestRow = within(table).getByRole('row', { name: /上锁的宝箱/ });
    expect(within(chestRow).getByText('箱子')).toBeTruthy();
    expect(within(chestRow).getByText('#242 (330)')).toBeTruthy();
    expect(within(chestRow).getByRole('link', { name: '#1377' }).getAttribute('href')).toBe(
      '/zone/1377',
    );

    // 筛选栏下拉与表格单元格同名，确认筛选栏独立渲染了物体类型下拉
    expect(screen.getByRole('option', { name: '箱子' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '钓鱼池' })).toBeTruthy();

    expect(urls[0]).toContain('/api/v1/objects?');
    expect(urls[0]).toContain('type=3');
  });

  it('当切换物体类型时应同步到 URL 并重新请求', async () => {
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

    renderList('/objects');

    expect(await screen.findByText('没有符合条件的物体。')).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox', { name: '类型' }), { target: { value: '25' } });

    expect(screen.getByTestId('location')).toHaveProperty('textContent', '/objects?type=25');
    expect(urls.some((href) => href.includes('type=25'))).toBe(true);
  });

  it('当没有匹配物体时应显示空态提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ total: 0, page: 1, pageSize: 20, items: [] }),
      })),
    );

    renderList('/objects?q=不存在的物体');

    expect(await screen.findByText('没有符合条件的物体。')).toBeTruthy();
  });

  it('当接口异常时应显示明确错误提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderList('/objects');

    expect(await screen.findByText(/物体列表加载失败/)).toBeTruthy();
  });
});
