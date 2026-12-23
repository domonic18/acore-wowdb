import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { QuestListPage } from '../src/features/quests/pages/QuestListPage';
import { LocaleProvider } from '../src/lib/i18n';

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderList(entry = '/quests') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <Routes>
            <Route path="/quests" element={<QuestListPage />} />
          </Routes>
          <LocationProbe />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_QUESTS = [
  {
    id: 2744,
    titleZh: '消失的行动',
    titleEn: 'The Vanishing',
    zoneOrSort: 51,
    zoneId: 51,
    zoneNameZh: '尘泥沼泽',
    zoneNameEn: 'Dustwallow Marsh',
    sortNameZh: '',
    questLevel: 40,
    minLevel: 35,
    questType: 81,
    typeNameZh: '地下城',
    side: 3,
    isDaily: false,
    isWeekly: false,
    isRepeatable: false,
    exclusiveGroup: 0,
    rewardXp: 2300,
    rewardMoney: 19000,
    rewardItemCount: 1,
    choiceItemCount: 1,
  },
  {
    id: 13834,
    titleZh: '纳克萨玛斯的陨落',
    titleEn: 'The Fall of Naxxramas',
    zoneOrSort: -81,
    zoneId: null,
    zoneNameZh: '',
    zoneNameEn: '',
    sortNameZh: '地下城',
    questLevel: 80,
    minLevel: 80,
    questType: 62,
    typeNameZh: '团队',
    side: 2,
    isDaily: true,
    isWeekly: true,
    isRepeatable: true,
    exclusiveGroup: 0,
    rewardXp: 0,
    rewardMoney: 0,
    rewardItemCount: 0,
    choiceItemCount: 0,
  },
  {
    id: 12070,
    titleZh: '黑骑士的召唤',
    titleEn: "The Black Knight's Call",
    zoneOrSort: -82,
    zoneId: null,
    zoneNameZh: '',
    zoneNameEn: '',
    sortNameZh: '世界事件',
    questLevel: 0,
    minLevel: 200,
    questType: 0,
    typeNameZh: '',
    side: 1,
    isDaily: false,
    isWeekly: false,
    isRepeatable: false,
    exclusiveGroup: 0,
    rewardXp: 0,
    rewardMoney: 0,
    rewardItemCount: 0,
    choiceItemCount: 0,
  },
];

const CATEGORIES = [
  { id: 81, nameZh: '地下城', nameEn: 'Dungeon', questCount: 2121 },
  { id: 82, nameZh: '世界事件', nameEn: 'World Events', questCount: 577 },
];

function ok(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('QuestListPage', () => {
  it('当接口返回任务列表时应渲染表格行、徽章、区域链接并把 URL 筛选透传给接口', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        urls.push(String(url));
        if (String(url).includes('/quests/categories')) return ok(CATEGORIES);
        return ok({ total: 3, page: 1, pageSize: 20, items: SAMPLE_QUESTS });
      }),
    );

    renderList(
      '/quests?side=3&zoneId=51&category=81&minQuestLevel=10&maxQuestLevel=60&sort=-level',
    );

    const firstLink = await screen.findByRole('link', { name: /消失的行动/ });
    expect(firstLink.getAttribute('href')).toBe('/quest/2744');
    expect(screen.getByText('共 3 个任务（第 1 / 1 页）')).toBeTruthy();
    expect(document.title).toBe('任务 - WLK 数据库 · WotLK DB');
    // 区域筛选条按 zoneId 查 nav-data 显示区域名，而不是裸 ID
    expect(screen.getByText('仅显示区域 灼热峡谷 的任务')).toBeTruthy();

    const table = screen.getByRole('table');
    const firstRow = within(table).getByRole('row', { name: /消失的行动/ });
    expect(within(firstRow).getByText('#2744')).toBeTruthy();
    expect(within(firstRow).getByText('40')).toBeTruthy();
    expect(within(firstRow).getByText('35')).toBeTruthy();
    expect(within(firstRow).getByText('双方')).toBeTruthy();
    expect(within(firstRow).getByText('地下城')).toBeTruthy();
    expect(
      within(firstRow)
        .getByRole('link', { name: /尘泥沼泽/ })
        .getAttribute('href'),
    ).toBe('/zone/51');

    const raidRow = within(table).getByRole('row', { name: /纳克萨玛斯的陨落/ });
    expect(within(raidRow).getByText('日常')).toBeTruthy();
    expect(within(raidRow).getByText('每周')).toBeTruthy();
    expect(within(raidRow).getByText('可重复')).toBeTruthy();
    expect(within(raidRow).getByText('团队')).toBeTruthy();

    const eventRow = within(table).getByRole('row', { name: /黑骑士的召唤/ });
    expect(within(eventRow).getByText('随玩家等级')).toBeTruthy();
    expect(within(eventRow).getAllByText('—')).toHaveLength(2);
    expect(within(eventRow).getByText('世界事件')).toBeTruthy();
    expect(within(eventRow).queryByRole('link', { name: /世界事件/ })).toBeNull();

    expect(screen.getByRole('option', { name: '世界事件' })).toBeTruthy();

    const listUrl = urls.find((href) => /\/api\/v1\/quests\?/.test(href));
    expect(listUrl).toContain('side=3');
    expect(listUrl).toContain('zoneId=51');
    expect(listUrl).toContain('category=81');
    expect(listUrl).toContain('minQuestLevel=10');
    expect(listUrl).toContain('maxQuestLevel=60');
    expect(listUrl).toContain('sort=-level');
  });

  it('当清除区域筛选时应移除 zoneId 并保留其余条件', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        if (String(url).includes('/quests/categories')) return ok(CATEGORIES);
        return ok({ total: 0, page: 1, pageSize: 20, items: [] });
      }),
    );

    renderList('/quests?side=2&zoneId=51&minQuestLevel=10');

    expect(await screen.findByText('没有符合条件的任务。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '清除区域筛选' }));

    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/quests?side=2&minQuestLevel=10',
    );
    expect(screen.queryByText('仅显示区域 灼热峡谷 的任务')).toBeNull();
  });

  it('当切换阵营与排序时应同步到 URL 并重新请求', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        urls.push(String(url));
        if (String(url).includes('/quests/categories')) return ok(CATEGORIES);
        return ok({ total: 0, page: 1, pageSize: 20, items: [] });
      }),
    );

    renderList('/quests');

    expect(await screen.findByText('没有符合条件的任务。')).toBeTruthy();

    fireEvent.change(screen.getByRole('combobox', { name: '阵营' }), { target: { value: '1' } });
    expect(screen.getByTestId('location')).toHaveProperty('textContent', '/quests?side=1');

    fireEvent.change(screen.getByRole('combobox', { name: '排序' }), {
      target: { value: '-level' },
    });
    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/quests?side=1&sort=-level',
    );
    expect(urls.some((href) => href.includes('side=1') && href.includes('sort=-level'))).toBe(true);
  });

  it('当点击重置筛选时应清空全部条件', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        if (String(url).includes('/quests/categories')) return ok(CATEGORIES);
        return ok({ total: 0, page: 1, pageSize: 20, items: [] });
      }),
    );

    renderList('/quests?side=2&q=野猪');

    expect(await screen.findByText('没有符合条件的任务。')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重置筛选' }));

    expect(screen.getByTestId('location')).toHaveProperty('textContent', '/quests');
  });

  it('当接口异常时应显示明确错误提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderList('/quests');

    expect(await screen.findByText(/任务列表加载失败/)).toBeTruthy();
  });
});
