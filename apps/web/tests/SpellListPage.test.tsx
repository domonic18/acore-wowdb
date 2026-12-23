import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SpellListPage } from '../src/features/spells/pages/SpellListPage';
import { LocaleProvider } from '../src/lib/i18n';

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderList(entry = '/spells') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <Routes>
            <Route path="/spells" element={<SpellListPage />} />
          </Routes>
          <LocationProbe />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_SPELLS = [
  {
    id: 133,
    nameZh: '火球术',
    nameEn: 'Fireball',
    rankZh: '等级 1',
    icon: 'spell_fire_flamebolt',
    categoryType: 1,
    schoolMask: 4,
    mechanic: 0,
    dispelType: 0,
    spellLevel: 1,
    classMask: 128,
    skillLineId: 0,
    castTimeMs: 1500,
    cooldownMs: 0,
    durationMs: 0,
    isMount: false,
    trainingCost: 100,
    cuFlags: 0,
  },
  {
    id: 116,
    nameZh: '寒冰箭',
    nameEn: 'Frostbolt',
    rankZh: '',
    icon: 'spell_frost_frostbolt02',
    categoryType: 1,
    schoolMask: 16,
    mechanic: 0,
    dispelType: 0,
    spellLevel: 4,
    classMask: 128,
    skillLineId: 0,
    castTimeMs: 0,
    cooldownMs: 0,
    durationMs: 0,
    isMount: false,
    trainingCost: null,
    cuFlags: 0,
  },
];

function ok(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SpellListPage', () => {
  it('当接口返回法术列表时应渲染表格行并把 URL 筛选透传给接口', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        urls.push(String(url));
        return ok({ total: 2, page: 1, pageSize: 20, items: SAMPLE_SPELLS });
      }),
    );

    renderList('/spells?school=4&class=128&category=1&minLevel=10&maxLevel=60&sort=-level');

    const firstLink = await screen.findByRole('link', { name: /火球术/ });
    expect(firstLink.getAttribute('href')).toBe('/spell/133');
    expect(screen.getByRole('heading', { name: '法术数据库' })).toBeTruthy();
    expect(screen.getByText('共 2 个法术（第 1 / 1 页）')).toBeTruthy();
    expect(document.title).toBe('法术 - WLK 数据库 · WotLK DB');

    const table = screen.getByRole('table');
    const firstRow = within(table).getByRole('row', { name: /火球术/ });
    expect(within(firstRow).getByText('#133')).toBeTruthy();
    expect(within(firstRow).getByText('1')).toBeTruthy();
    expect(within(firstRow).getByText('火焰')).toBeTruthy();
    expect(within(firstRow).getByText('职业技能')).toBeTruthy();
    expect(within(firstRow).getByText('法师')).toBeTruthy();
    expect(within(firstRow).getByText('1.5 秒施法时间')).toBeTruthy();

    const secondRow = within(table).getByRole('row', { name: /寒冰箭/ });
    expect(
      within(secondRow)
        .getByRole('link', { name: /寒冰箭/ })
        .getAttribute('href'),
    ).toBe('/spell/116');
    expect(within(secondRow).getByText('冰霜')).toBeTruthy();
    expect(within(secondRow).getByText('瞬发')).toBeTruthy();

    const listUrl = urls.find((href) => /\/api\/v1\/spells\?/.test(href));
    expect(listUrl).toContain('school=4');
    expect(listUrl).toContain('class=128');
    expect(listUrl).toContain('category=1');
    expect(listUrl).toContain('minLevel=10');
    expect(listUrl).toContain('maxLevel=60');
    expect(listUrl).toContain('sort=-level');
  });

  it('当切换学派与排序时应同步到 URL 并重新请求', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        urls.push(String(url));
        return ok({ total: 0, page: 1, pageSize: 20, items: [] });
      }),
    );

    renderList('/spells');

    expect(await screen.findByText('没有符合条件的法术。')).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox', { name: '学派' }), { target: { value: '16' } });
    expect(screen.getByTestId('location')).toHaveProperty('textContent', '/spells?school=16');

    fireEvent.change(screen.getByRole('combobox', { name: '排序' }), {
      target: { value: '-level' },
    });
    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/spells?school=16&sort=-level',
    );
    expect(urls.some((href) => href.includes('school=16') && href.includes('sort=-level'))).toBe(
      true,
    );
  });

  it('当点击重置筛选时应清空全部条件', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ok({ total: 0, page: 1, pageSize: 20, items: [] })),
    );

    renderList('/spells?q=火球&school=4');

    expect(await screen.findByText('没有符合条件的法术。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重置筛选' }));

    expect(screen.getByTestId('location')).toHaveProperty('textContent', '/spells');
  });

  it('当接口异常时应显示明确错误提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderList('/spells');

    expect(await screen.findByText(/法术列表加载失败/)).toBeTruthy();
  });
});
