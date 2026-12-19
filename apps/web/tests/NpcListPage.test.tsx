import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NpcListPage } from '../src/features/npcs/pages/NpcListPage';
import { LocaleProvider } from '../src/lib/i18n';

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderList(entry = '/npcs') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <Routes>
            <Route path="/npcs" element={<NpcListPage />} />
          </Routes>
          <LocationProbe />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_NPC = {
  id: 30641,
  nameZh: '辛达苟萨',
  nameEn: 'Sindragosa',
  subNameZh: '冰霜女王',
  subNameEn: 'Frost Queen',
  icon: '',
  displayId: 29667,
  minLevel: 80,
  maxLevel: 83,
  rankType: 3,
  creatureType: 1,
  typeNameZh: '野兽',
  familyId: 42,
  familyNameZh: '龙类',
  factionId: 16,
  npcFlags: 0x1,
  zoneId: 4812,
  baseCreatureId: null,
  difficultyIds: [36853],
  isBoss: true,
  cuFlags: 0,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('NpcListPage', () => {
  it('当接口返回 NPC 列表时应渲染表格行、首领标记与悬浮 Tooltip', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        urls.push(href);
        if (href.includes('/api/v1/tooltip/npc/30641')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              key: 'npc:30641',
              entityType: 'npc',
              id: 30641,
              nameZh: '辛达苟萨',
              nameEn: 'Sindragosa',
              quality: -1,
              icon: '',
              lines: [{ text: '等级 80 - 83', color: '#ffffff' }],
            }),
          } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ total: 1, page: 1, pageSize: 20, items: [SAMPLE_NPC] }),
        } as unknown as Response;
      }),
    );

    renderList('/npcs?rank=3&isBoss=1');

    const link = await screen.findByRole('link', { name: /辛达苟萨/ });
    expect(link.getAttribute('href')).toBe('/npc/30641');
    expect(link.style.color).toBe('rgb(255, 32, 32)');
    const row = within(screen.getByRole('table')).getByRole('row', { name: /辛达苟萨/ });
    expect(within(row).getByText('<冰霜女王>')).toBeTruthy();
    expect(within(row).getByText('首领')).toBeTruthy();
    expect(within(row).getByText('80 - 83')).toBeTruthy();
    expect(within(row).getByText('世界首领')).toBeTruthy();
    expect(within(row).getByText('野兽')).toBeTruthy();
    expect(within(row).getByText('· 龙类')).toBeTruthy();
    expect(within(row).getByText('对话')).toBeTruthy();
    // 筛选栏选项与表格列同名，确认筛选栏独立渲染了精英类型下拉
    expect(screen.getByRole('option', { name: '世界首领' })).toBeTruthy();
    expect(urls[0]).toContain('/api/v1/npcs?');
    expect(urls[0]).toContain('rank=3');
    expect(urls[0]).toContain('isBoss=true');

    fireEvent.mouseEnter(link.parentElement ?? link);

    expect(await screen.findByRole('tooltip')).toBeTruthy();
    expect(screen.getByText('等级 80 - 83')).toBeTruthy();
  });

  it('当 URL 带阵营筛选时应透传 side 并在选择阵营后同步 URL', async () => {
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

    renderList('/npcs?side=2');

    expect(await screen.findByText('没有符合条件的 NPC。')).toBeTruthy();
    expect(urls[0]).toContain('side=2');

    const sideSelect = screen.getByRole('combobox', { name: '阵营' });
    expect(sideSelect).toHaveProperty('value', '2');
    expect(screen.getByRole('option', { name: '全部阵营' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '双方' })).toBeTruthy();

    fireEvent.change(sideSelect, { target: { value: '1' } });

    expect(screen.getByTestId('location')).toHaveProperty('textContent', '/npcs?side=1');
    expect(urls.some((href) => href.includes('side=1'))).toBe(true);
  });

  it('当没有匹配 NPC 时应显示空态提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ total: 0, page: 1, pageSize: 20, items: [] }),
      })),
    );

    renderList('/npcs?q=不存在的生物');

    expect(await screen.findByText('没有符合条件的 NPC。')).toBeTruthy();
  });

  it('当接口异常时应显示明确错误提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderList('/npcs');

    expect(await screen.findByText(/NPC 列表加载失败/)).toBeTruthy();
  });
});
