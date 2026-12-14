import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ItemListPage } from '../src/features/items/pages/ItemListPage';

function renderList(entry = '/items') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <ItemListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_ITEM = {
  id: 49623,
  nameZh: '影之哀伤',
  nameEn: 'Shadowmourne',
  descriptionZh: '',
  icon: 'inv_axe_113',
  displayId: 65153,
  quality: 5,
  itemClass: 2,
  itemSubclass: 1,
  inventoryType: 17,
  itemLevel: 284,
  requiredLevel: 80,
  bonding: 1,
  allowableClassMask: -1,
  allowableRaceMask: -1,
  itemSetId: null,
  sourceMask: 0,
  armor: 0,
  dps: 344.05,
  delay: 3700,
  stats: {
    str: 223,
    agi: 0,
    sta: 198,
    int: 0,
    spi: 0,
    sp: 0,
    ap: 0,
    crit: 114,
    haste: 0,
    hit: 0,
    arp: 114,
    resil: 0,
  },
  cuFlags: 0,
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ItemListPage', () => {
  it('当接口返回物品列表时应渲染表格行、占位图标与悬浮纯文本 Tooltip', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        urls.push(href);
        if (href.includes('/api/v1/tooltip/item/49623')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              key: 'item:49623',
              entityType: 'item',
              id: 49623,
              nameZh: '影之哀伤',
              nameEn: 'Shadowmourne',
              quality: 5,
              icon: 'inv_axe_113',
              lines: [
                { text: '物品等级 284', color: '#ffd100' },
                { text: '<script>alert(1)</script>', color: '#1eff00' },
              ],
            }),
          } as unknown as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({ total: 1, page: 1, pageSize: 20, items: [SAMPLE_ITEM] }),
        } as unknown as Response;
      }),
    );

    renderList('/items?quality=5&minIlvl=200');

    const link = await screen.findByRole('link', { name: /影之哀伤/ });
    expect(link.getAttribute('href')).toBe('/item/49623');
    expect(screen.getByText('双手斧')).toBeTruthy();
    expect(screen.getByText('284')).toBeTruthy();
    expect(urls[0]).toContain('/api/v1/items?');
    expect(urls[0]).toContain('quality=5');
    expect(urls[0]).toContain('minIlvl=200');

    fireEvent.mouseEnter(link.parentElement ?? link);

    expect(await screen.findByRole('tooltip')).toBeTruthy();
    expect(screen.getByText('物品等级 284')).toBeTruthy();
    expect(screen.getByText('<script>alert(1)</script>')).toBeTruthy();
    expect(document.querySelector('script')).toBeNull();
  });

  it('当没有匹配物品时应显示空态提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ total: 0, page: 1, pageSize: 20, items: [] }),
      })),
    );

    renderList('/items?q=不存在的武器');

    expect(await screen.findByText('没有符合条件的物品。')).toBeTruthy();
  });

  it('当接口异常时应显示明确错误提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderList('/items');

    expect(await screen.findByText(/物品列表加载失败/)).toBeTruthy();
  });
});
