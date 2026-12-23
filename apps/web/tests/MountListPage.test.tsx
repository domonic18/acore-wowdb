import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MountListPage } from '../src/features/mounts/pages/MountListPage';
import { LocaleProvider } from '../src/lib/i18n';

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderList(entry = '/mounts') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <Routes>
            <Route path="/mounts" element={<MountListPage />} />
          </Routes>
          <LocationProbe />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_MOUNTS = [
  {
    spellId: 17481,
    nameZh: '无敌',
    nameEn: 'Invincible',
    icon: 'ability_mount_undeadhorse',
    mountType: 'flying',
    speedGround: 0,
    speedFlying: 280,
    sourceMask: 1,
    side: 'both',
    itemId: 50818,
    itemNameZh: '无敌的缰绳',
    itemNameEn: 'Reins of the Invincible',
    itemQuality: 4,
    creatureId: 32143,
    creatureNameZh: '无敌',
    cuFlags: 0,
  },
  {
    spellId: 17454,
    nameZh: '迅捷紫色机械陆行鸟',
    nameEn: 'Swift Purple Mechanostrider',
    icon: '',
    mountType: 'ground',
    speedGround: 60,
    speedFlying: 0,
    sourceMask: 2,
    side: 'alliance',
    itemId: null,
    itemNameZh: '',
    itemNameEn: '',
    itemQuality: -1,
    creatureId: null,
    creatureNameZh: '',
    cuFlags: 0,
  },
];

function ok(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MountListPage', () => {
  it('当接口返回坐骑列表时应渲染速度、缰绳与模型链接并把筛选透传给接口', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        urls.push(String(url));
        return ok({ total: 2, page: 1, pageSize: 20, items: SAMPLE_MOUNTS });
      }),
    );

    renderList('/mounts?type=flying&side=horde&sort=-speed');

    expect(await screen.findByText('共 2 个坐骑（第 1 / 1 页）')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '坐骑数据库' })).toBeTruthy();
    expect(document.title).toBe('坐骑 - WLK 数据库 · WotLK DB');

    const table = screen.getByRole('table');
    const firstRow = within(table).getByRole('row', { name: /无敌的缰绳/ });
    expect(within(firstRow).getByText('#17481')).toBeTruthy();
    expect(within(firstRow).getByText('飞行')).toBeTruthy();
    expect(within(firstRow).getByText('双方')).toBeTruthy();
    expect(within(firstRow).getByText('飞行 +280%')).toBeTruthy();
    expect(
      within(firstRow)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(expect.arrayContaining(['/spell/17481', '/item/50818', '/npc/32143']));

    const secondRow = within(table).getByRole('row', { name: /迅捷紫色机械陆行鸟/ });
    expect(
      within(secondRow)
        .getByRole('link', { name: /迅捷紫色机械陆行鸟/ })
        .getAttribute('href'),
    ).toBe('/spell/17454');
    expect(within(secondRow).getByText('地面')).toBeTruthy();
    expect(within(secondRow).getByText('联盟')).toBeTruthy();
    expect(within(secondRow).getByText('地面 +60%')).toBeTruthy();
    expect(within(secondRow).getAllByText('—')).toHaveLength(2);

    const listUrl = urls.find((href) => /\/api\/v1\/mounts\?/.test(href));
    expect(listUrl).toContain('mountType=flying');
    expect(listUrl).toContain('side=horde');
    expect(listUrl).toContain('sort=-speed');
  });

  it('当切换类型、阵营与排序时应同步到 URL 并重新请求', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        urls.push(String(url));
        return ok({ total: 0, page: 1, pageSize: 20, items: [] });
      }),
    );

    renderList('/mounts');

    expect(await screen.findByText('没有符合条件的坐骑。')).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox', { name: '类型' }), {
      target: { value: 'flying' },
    });
    expect(screen.getByTestId('location')).toHaveProperty('textContent', '/mounts?type=flying');

    fireEvent.change(screen.getByRole('combobox', { name: '阵营' }), {
      target: { value: 'horde' },
    });
    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/mounts?type=flying&side=horde',
    );

    fireEvent.change(screen.getByRole('combobox', { name: '排序' }), {
      target: { value: '-speed' },
    });
    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/mounts?type=flying&side=horde&sort=-speed',
    );
    expect(
      urls.some(
        (href) =>
          href.includes('mountType=flying') &&
          href.includes('side=horde') &&
          href.includes('sort=-speed'),
      ),
    ).toBe(true);
  });

  it('当点击重置筛选时应清空全部条件', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ok({ total: 0, page: 1, pageSize: 20, items: [] })),
    );

    renderList('/mounts?q=无敌&type=flying');

    expect(await screen.findByText('没有符合条件的坐骑。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重置筛选' }));

    expect(screen.getByTestId('location')).toHaveProperty('textContent', '/mounts');
  });

  it('当接口异常时应显示明确错误提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderList('/mounts');

    expect(await screen.findByText(/坐骑列表加载失败/)).toBeTruthy();
  });
});
