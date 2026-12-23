import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AchievementDetailPage } from '../src/features/dicts/pages/AchievementDetailPage';
import { AchievementListPage } from '../src/features/dicts/pages/AchievementListPage';
import { CurrencyDetailPage } from '../src/features/dicts/pages/CurrencyDetailPage';
import { CurrencyListPage } from '../src/features/dicts/pages/CurrencyListPage';
import { EventDetailPage } from '../src/features/dicts/pages/EventDetailPage';
import { EventListPage } from '../src/features/dicts/pages/EventListPage';
import { FactionDetailPage } from '../src/features/dicts/pages/FactionDetailPage';
import { FactionListPage } from '../src/features/dicts/pages/FactionListPage';
import { ItemSetDetailPage } from '../src/features/dicts/pages/ItemSetDetailPage';
import { ItemSetListPage } from '../src/features/dicts/pages/ItemSetListPage';
import { SkillDetailPage } from '../src/features/dicts/pages/SkillDetailPage';
import { SkillListPage } from '../src/features/dicts/pages/SkillListPage';
import { TitleDetailPage } from '../src/features/dicts/pages/TitleDetailPage';
import { TitleListPage } from '../src/features/dicts/pages/TitleListPage';
import { LocaleProvider } from '../src/lib/i18n';

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderAt(entry: string, element: ReactNode, pattern = '*') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <Routes>
            <Route path={pattern} element={element} />
          </Routes>
          <LocationProbe />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const NOT_FOUND = Symbol('not-found');
type RouteBody = unknown;

/** 按 API 路径（去掉 /api/v1 前缀）打桩；未登记或登记为 NOT_FOUND 的路径一律 404 */
function stubRoutes(routes: Readonly<Record<string, RouteBody>>) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      const { pathname, search } = new URL(url);
      const key = pathname.replace(/^\/api\/v1/, '');
      calls.push(`${key}${search}`);
      const body: RouteBody = routes[key];
      if (body === undefined || body === NOT_FOUND) {
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }
      return { ok: true, status: 200, json: async () => body } as unknown as Response;
    }),
  );
  return calls;
}

const EMPTY_PAGE = { total: 0, page: 1, pageSize: 20, items: [] };

function pageOf<T>(items: readonly T[]) {
  return { total: items.length, page: 1, pageSize: 20, items };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// ------------------------------------------------------------
// 样本
// ------------------------------------------------------------

const ITEM_SET_ROW = {
  id: 831,
  nameZh: '圣光使徒战甲',
  nameEn: 'Lightbringer Battlegear',
  classMask: 2,
  setType: 'tier',
  minItemLevel: 200,
  maxItemLevel: 219,
  pieceCount: 5,
};

const ITEM_SET_DETAIL = {
  ...ITEM_SET_ROW,
  requiredSkillId: 164,
  requiredSkillRank: 1,
  pieces: [
    {
      itemId: 45362,
      nameZh: '圣光使徒头盔',
      nameEn: 'Lightbringer Faceguard',
      icon: 'inv_helmet_74',
      quality: 4,
      itemLevel: 219,
      reqLevel: 80,
      inventoryType: 1,
    },
  ],
  bonuses: [
    {
      threshold: 2,
      spellId: 67914,
      spellNameZh: '套装加成：圣光闪现',
      spellNameEn: 'Set Bonus: Flash of Light',
      spellIcon: 'spell_holy_flashheal',
      spellDescriptionZh: '使你的圣光闪现法术恢复的生命值提高5%。',
    },
  ],
};

const SKILL_164 = {
  id: 164,
  categoryId: 11,
  categoryNameZh: '专业',
  categoryNameEn: 'Professions',
  nameZh: '锻造',
  nameEn: 'Blacksmithing',
  icon: 'trade_blacksmithing',
  descriptionZh: '锻造技能允许你制造武器和护甲。',
};

const ACHIEVEMENT_CATEGORIES = {
  categories: [
    { id: 92, parentId: null, nameZh: '综合', nameEn: 'General', uiOrder: 0, count: 53 },
    { id: 95, parentId: 92, nameZh: '经典', nameEn: 'Classic', uiOrder: 1, count: 53 },
    {
      id: 96,
      parentId: null,
      nameZh: '地下城与团队',
      nameEn: 'Dungeons & Raids',
      uiOrder: 2,
      count: 458,
    },
  ],
};

const ACHIEVEMENT_ROW = {
  id: 1288,
  nameZh: '天灾克星',
  nameEn: 'Scourgebane',
  descriptionZh: '击败纳克萨玛斯的所有首领。',
  categoryId: 95,
  categoryNameZh: '经典',
  categoryNameEn: 'Classic',
  parentCategoryId: 92,
  points: 10,
  side: 3,
  icon: 'achievement_boss_kelthuzad_01',
  rewardZh: '',
};

const ACHIEVEMENT_ROWS = [
  ACHIEVEMENT_ROW,
  {
    ...ACHIEVEMENT_ROW,
    id: 1311,
    nameZh: '为银色竞技场欢呼',
    nameEn: 'Cheer for the Silver Arena',
    descriptionZh: null,
    points: 25,
    side: 1,
    rewardZh: '奖励：银色竞技场战袍',
  },
];

const ACHIEVEMENT_DETAIL = {
  ...ACHIEVEMENT_ROW,
  prevAchievement: {
    id: 1279,
    nameZh: '荣耀之路',
    nameEn: 'Road to Glory',
    points: 10,
    icon: 'achievement_achievement_cheap',
  },
  criteria: [
    {
      id: 1,
      criteriaType: 0,
      assetId: 15956,
      quantity: 5,
      descriptionZh: '击败萨菲隆',
      orderIndex: 0,
    },
    {
      id: 2,
      criteriaType: 0,
      assetId: 15990,
      quantity: 1,
      descriptionZh: '击败克尔苏加德',
      orderIndex: 1,
    },
  ],
  detail: { instanceId: 533, uiOrder: 0, minimumCriteria: 2, sharesCriteria: 0 },
};

const FACTION_ROW = {
  id: 72,
  parentFactionId: 469,
  parentNameZh: '联盟',
  parentNameEn: 'Alliance',
  nameZh: '暴风城',
  nameEn: 'Stormwind',
  side: 1,
  categoryId: 72,
};

const FACTION_ROWS = [
  FACTION_ROW,
  {
    id: 469,
    parentFactionId: null,
    parentNameZh: '',
    parentNameEn: '',
    nameZh: '联盟',
    nameEn: 'Alliance',
    side: 1,
    categoryId: null,
  },
];

const FACTION_DETAIL = {
  ...FACTION_ROW,
  descriptionZh: '暴风城是人类王国的首都。',
  detail: {
    reputationListId: 72,
    baseRepValues: [11000, 0, 0, 0],
    repFlags: [0, 0, 0, 0],
    // 人类 | 矮人 | 暗夜精灵 | 侏儒 | 德莱尼
    raceMasks: [1101, 0, 0, 0],
    spilloverRateIn: 0,
    spilloverRateOut: 0,
    spilloverMaxRankIn: 0,
    parentFactionCap: 0,
  },
};

const SKILL_CATEGORIES = {
  categories: [
    { id: 11, nameZh: '专业', nameEn: 'Professions', count: 14 },
    { id: 7, nameZh: '武器技能', nameEn: 'Weapon Skills', count: 12 },
  ],
};

const EVENT_ROWS = [
  {
    id: 1,
    holidayId: 141,
    nameZh: '春节',
    nameEn: 'Lunar Festival',
    descriptionZh: '庆祝农历新年。',
    icon: 'Calendar_LunarFestival',
    detail: {
      occurrenceSec: 604_800,
      lengthSec: 86_400,
      holidayStage: 0,
      worldEvent: 1,
      announce: 0,
    },
  },
  {
    id: 77,
    holidayId: 0,
    nameZh: '天灾入侵',
    nameEn: 'Scourge Invasion',
    descriptionZh: null,
    icon: 'Calendar_ScourgeInvasion',
    detail: { occurrenceSec: 0, lengthSec: 0, holidayStage: 0, worldEvent: 0, announce: 0 },
  },
];

const TITLE_ROWS = [
  { id: 1, nameMaleZh: '列兵', nameFemaleZh: '列兵', nameEn: 'Private', side: 3 },
  { id: 63, nameMaleZh: '审判者', nameFemaleZh: '女审判官', nameEn: 'Justicar', side: 1 },
];

const TITLE_DETAIL = {
  ...TITLE_ROWS[1],
  source: { conditionId: 279, maskId: 1 },
};

const CURRENCY_CATEGORIES = {
  categories: [
    { id: 1, nameZh: '经典', nameEn: 'Classic', count: 1 },
    { id: 2, nameZh: '燃烧的远征', nameEn: 'The Burning Crusade', count: 6 },
  ],
};

const CURRENCY_ROW = {
  id: 1,
  itemId: 40753,
  categoryId: 2,
  categoryNameZh: '燃烧的远征',
  categoryNameEn: 'The Burning Crusade',
  nameZh: '英雄纹章',
  nameEn: 'Emblem of Valor',
  icon: 'spell_holy_protectionofthequeen',
  descriptionZh: '可用于兑换护甲与武器。',
};

// ------------------------------------------------------------
// 列表页公共三态
// ------------------------------------------------------------

const LIST_CASES = [
  { name: '套装', path: '/item-sets', api: '/item-sets', element: <ItemSetListPage /> },
  {
    name: '成就',
    path: '/achievements',
    api: '/achievements',
    element: <AchievementListPage />,
  },
  { name: '阵营', path: '/factions', api: '/factions', element: <FactionListPage /> },
  { name: '专业', path: '/skills', api: '/skills', element: <SkillListPage /> },
  { name: '事件', path: '/events', api: '/events', element: <EventListPage /> },
  { name: '头衔', path: '/titles', api: '/titles', element: <TitleListPage /> },
  {
    name: '货币',
    path: '/currencies',
    api: '/currencies',
    element: <CurrencyListPage />,
  },
];

const CATEGORY_ROUTES: Readonly<Record<string, RouteBody>> = {
  '/achievements/categories': { categories: [] },
  '/skills/categories': { categories: [] },
  '/currencies/categories': { categories: [] },
};

describe('字典列表页公共三态', () => {
  it.each(LIST_CASES)('当 $name 列表接口失败时应提示加载失败', async ({ path, api, element }) => {
    stubRoutes({ ...CATEGORY_ROUTES, [api]: NOT_FOUND });

    renderAt(path, element, '*');

    expect(await screen.findByText('列表加载失败，请确认筛选条件或稍后重试。')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
  });

  it.each(LIST_CASES)(
    '当 $name 列表为空时应提示没有符合条件的记录且不渲染分页',
    async ({ path, api, element }) => {
      stubRoutes({ ...CATEGORY_ROUTES, [api]: EMPTY_PAGE });

      renderAt(path, element, '*');

      expect(await screen.findByText('没有符合条件的记录。')).toBeTruthy();
      expect(screen.queryByRole('button', { name: '上一页' })).toBeNull();
      expect(screen.queryByRole('table')).toBeNull();
    },
  );
});

// ------------------------------------------------------------
// 套装
// ------------------------------------------------------------

describe('ItemSetListPage', () => {
  it('当接口返回套装列表时应渲染表格行并把 URL 筛选透传给接口', async () => {
    const calls = stubRoutes({
      '/item-sets': pageOf([
        ITEM_SET_ROW,
        {
          ...ITEM_SET_ROW,
          id: 2,
          nameZh: '角斗士的战衣',
          classMask: 0,
          setType: 'pvp',
          minItemLevel: 245,
          maxItemLevel: 245,
        },
      ]),
    });

    renderAt('/item-sets?class=8&setType=tier', <ItemSetListPage />, '*');

    expect(await screen.findByText('共 2 个套装（第 1 / 1 页）')).toBeTruthy();
    expect(calls[0]).toContain('class=8');
    expect(calls[0]).toContain('setType=tier');
    expect(document.title).toBe('套装 - WLK 数据库 · WotLK DB');

    const table = screen.getByRole('table');
    const tierRow = within(table).getByRole('row', { name: /圣光使徒战甲/ });
    expect(
      within(tierRow)
        .getByRole('link', { name: /圣光使徒战甲/ })
        .getAttribute('href'),
    ).toBe('/item-set/831');
    expect(within(tierRow).getByText('团队套装')).toBeTruthy();
    expect(within(tierRow).getByText('圣骑士')).toBeTruthy();
    expect(within(tierRow).getByText('5 件')).toBeTruthy();
    expect(within(tierRow).getByText('200 - 219')).toBeTruthy();

    const pvpRow = within(table).getByRole('row', { name: /角斗士的战衣/ });
    expect(within(pvpRow).getByText('PvP 套装')).toBeTruthy();
    expect(within(pvpRow).getByText('全职业')).toBeTruthy();
    expect(within(pvpRow).getByText('245')).toBeTruthy();
  });

  it('当切换职业筛选时应回写到 URL 并重新请求', async () => {
    const calls = stubRoutes({ '/item-sets': pageOf([ITEM_SET_ROW]) });

    renderAt('/item-sets', <ItemSetListPage />, '*');

    await screen.findByText('共 1 个套装（第 1 / 1 页）');
    fireEvent.change(screen.getByRole('combobox', { name: '职业' }), { target: { value: '3' } });

    expect((await screen.findByTestId('location')).textContent).toBe('/item-sets?class=3');
    await waitForCalls(calls, 2);
    expect(calls[1]).toContain('class=3');
    expect(calls[1]).not.toContain('setType=');
  });
});

async function waitForCalls(calls: string[], count: number) {
  await vi.waitFor(() => expect(calls.length).toBeGreaterThanOrEqual(count));
}

describe('ItemSetDetailPage', () => {
  it('当套装存在时应渲染部件、加成与需求专业', async () => {
    stubRoutes({
      '/item-sets/831': ITEM_SET_DETAIL,
      '/skills/164': SKILL_164,
    });

    renderAt('/item-set/831', <ItemSetDetailPage />, '/item-set/:id');

    expect(await screen.findByRole('heading', { level: 1, name: '圣光使徒战甲' })).toBeTruthy();
    expect(screen.getByText('Lightbringer Battlegear')).toBeTruthy();
    expect(document.title).toBe('圣光使徒战甲 - 套装 - WLK 数据库 · WotLK DB');
    expect(screen.getByRole('link', { name: '套装数据库' }).getAttribute('href')).toBe(
      '/item-sets',
    );
    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/itemset=831',
    );

    const facts = screen.getByRole('heading', { name: '基础信息' }).parentElement!;
    expect(within(facts).getByText('#831')).toBeTruthy();
    expect(within(facts).getByText('团队套装')).toBeTruthy();
    expect(within(facts).getByText('圣骑士')).toBeTruthy();
    expect(within(facts).getByText('200 - 219')).toBeTruthy();
    expect((await within(facts).findByRole('link', { name: /锻造/ })).getAttribute('href')).toBe(
      '/skill/164',
    );
    expect(within(facts).getByText('（技能等级 1）')).toBeTruthy();

    const pieces = screen.getByRole('heading', { name: '部件' }).parentElement!;
    expect(
      within(pieces)
        .getByRole('link', { name: /圣光使徒头盔/ })
        .getAttribute('href'),
    ).toBe('/item/45362');
    expect(within(pieces).getByText('装等 219 · 需求等级 80')).toBeTruthy();

    const bonuses = screen.getByRole('heading', { name: '套装加成' }).parentElement!;
    expect(within(bonuses).getByText('（2）件')).toBeTruthy();
    expect(
      within(bonuses)
        .getByRole('link', { name: /套装加成：圣光闪现/ })
        .getAttribute('href'),
    ).toBe('/spell/67914');
    expect(within(bonuses).getByText('使你的圣光闪现法术恢复的生命值提高5%。')).toBeTruthy();
  });
});

// ------------------------------------------------------------
// 成就
// ------------------------------------------------------------

describe('AchievementListPage', () => {
  it('当接口返回成就与分类时应渲染分类树、表格行并透传筛选', async () => {
    const calls = stubRoutes({
      '/achievements/categories': ACHIEVEMENT_CATEGORIES,
      '/achievements': pageOf(ACHIEVEMENT_ROWS),
    });

    renderAt('/achievements?side=3', <AchievementListPage />, '*');

    expect(await screen.findByText('共 2 个成就（第 1 / 1 页）')).toBeTruthy();
    expect(calls.some((call) => call.startsWith('/achievements?') && call.includes('side=3'))).toBe(
      true,
    );

    const sidebar = await screen.findByRole('complementary', { name: '成就分类' });
    expect(
      within(sidebar)
        .getByRole('button', { name: /^全部分类/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    expect(within(sidebar).getByRole('button', { name: /^综合/ }).textContent).toMatch(/53$/);
    expect(within(sidebar).getByRole('button', { name: /^经典/ }).textContent).toMatch(/53$/);
    expect(within(sidebar).getByRole('button', { name: /^地下城与团队/ }).textContent).toMatch(
      /458$/,
    );

    const table = screen.getByRole('table');
    const row = within(table).getByRole('row', { name: /天灾克星/ });
    expect(
      within(row)
        .getByRole('link', { name: /天灾克星/ })
        .getAttribute('href'),
    ).toBe('/achievement/1288');
    expect(within(row).getByRole('link', { name: '经典' }).getAttribute('href')).toBe(
      '/achievements?category=95',
    );
    expect(within(row).getByText('10')).toBeTruthy();
    expect(within(row).getByText('双方')).toBeTruthy();

    const rewardRow = within(table).getByRole('row', { name: /为银色竞技场欢呼/ });
    expect(within(rewardRow).getByText('联盟')).toBeTruthy();
    expect(within(rewardRow).getByText('奖励：银色竞技场战袍')).toBeTruthy();
  });

  it('当点击侧栏子分类时应回写 URL 并按分类重新请求', async () => {
    const calls = stubRoutes({
      '/achievements/categories': ACHIEVEMENT_CATEGORIES,
      '/achievements': pageOf(ACHIEVEMENT_ROWS),
    });

    renderAt('/achievements', <AchievementListPage />, '*');

    await screen.findByText('共 2 个成就（第 1 / 1 页）');
    fireEvent.click(
      within(screen.getByRole('complementary', { name: '成就分类' })).getByRole('button', {
        name: /^经典/,
      }),
    );

    expect((await screen.findByTestId('location')).textContent).toBe('/achievements?category=95');
    await waitForCalls(calls, 3);
    expect(calls[2]).toContain('category=95');
    expect(
      within(await screen.findByRole('complementary', { name: '成就分类' }))
        .getByRole('button', {
          name: /^经典/,
        })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });
});

describe('AchievementDetailPage', () => {
  it('当成就存在时应渲染基础信息、描述、前置成就与标准', async () => {
    stubRoutes({ '/achievements/1288': ACHIEVEMENT_DETAIL });

    renderAt('/achievement/1288', <AchievementDetailPage />, '/achievement/:id');

    expect(await screen.findByRole('heading', { level: 1, name: '天灾克星' })).toBeTruthy();
    expect(document.title).toBe('天灾克星 - 成就 - WLK 数据库 · WotLK DB');

    const facts = screen.getByRole('heading', { name: '基础信息' }).parentElement!;
    expect(within(facts).getByText('#1288')).toBeTruthy();
    expect(within(facts).getByRole('link', { name: '经典' }).getAttribute('href')).toBe(
      '/achievements?category=95',
    );
    expect(within(facts).getByText('双方')).toBeTruthy();
    expect(within(facts).getByText('#533')).toBeTruthy();
    expect(within(facts).getByText('2')).toBeTruthy();
    expect(within(facts).queryByText('奖励')).toBeNull();

    expect(screen.getByText('击败纳克萨玛斯的所有首领。')).toBeTruthy();

    const prev = screen.getByRole('heading', { name: '前置成就' }).parentElement!;
    expect(
      within(prev)
        .getByRole('link', { name: /荣耀之路/ })
        .getAttribute('href'),
    ).toBe('/achievement/1279');
    expect(within(prev).getByText('点数: 10')).toBeTruthy();

    const criteria = screen.getByRole('heading', { name: '标准' }).parentElement!;
    expect(within(criteria).getByText('击败萨菲隆')).toBeTruthy();
    expect(within(criteria).getByText('需要 5')).toBeTruthy();
    expect(within(criteria).getByText('击败克尔苏加德')).toBeTruthy();
    expect(within(criteria).queryAllByText('需要 1')).toHaveLength(0);
  });
});

// ------------------------------------------------------------
// 阵营
// ------------------------------------------------------------

describe('FactionListPage', () => {
  it('当接口返回阵营列表时应渲染上级阵营、阵营归属与声望列', async () => {
    const calls = stubRoutes({ '/factions': pageOf(FACTION_ROWS) });

    renderAt('/factions?side=1&sort=-name', <FactionListPage />, '*');

    expect(await screen.findByText('共 2 个阵营（第 1 / 1 页）')).toBeTruthy();
    expect(calls[0]).toContain('side=1');
    expect(calls[0]).toContain('sort=-name');

    const table = screen.getByRole('table');
    const stormwindRow = within(table).getByRole('row', { name: /暴风城/ });
    expect(
      within(stormwindRow)
        .getByRole('link', { name: /暴风城/ })
        .getAttribute('href'),
    ).toBe('/faction/72');
    expect(within(stormwindRow).getByRole('link', { name: /联盟/ }).getAttribute('href')).toBe(
      '/faction/469',
    );
    expect(within(stormwindRow).getAllByText('联盟')).toHaveLength(2);
    expect(within(stormwindRow).getByText('有声望条')).toBeTruthy();

    const allianceRow = within(table).getByRole('row', { name: /^联盟/ });
    expect(within(allianceRow).getByText('—')).toBeTruthy();
    expect(within(allianceRow).getByText('无')).toBeTruthy();
  });

  it('当切换阵营筛选时应回写 URL 并重新请求', async () => {
    const calls = stubRoutes({ '/factions': pageOf(FACTION_ROWS) });

    renderAt('/factions', <FactionListPage />, '*');

    await screen.findByText('共 2 个阵营（第 1 / 1 页）');
    fireEvent.change(screen.getByRole('combobox', { name: '阵营' }), { target: { value: '2' } });

    expect((await screen.findByTestId('location')).textContent).toBe('/factions?side=2');
    await waitForCalls(calls, 2);
    expect(calls[1]).toContain('side=2');
  });
});

describe('FactionDetailPage', () => {
  it('当阵营存在时应渲染上级阵营、声望组与初始声望表', async () => {
    stubRoutes({ '/factions/72': FACTION_DETAIL });

    renderAt('/faction/72', <FactionDetailPage />, '/faction/:id');

    expect(await screen.findByRole('heading', { level: 1, name: '暴风城' })).toBeTruthy();
    expect(screen.getByText('Stormwind')).toBeTruthy();
    expect(screen.getByText('暴风城是人类王国的首都。')).toBeTruthy();

    const facts = screen.getByRole('heading', { name: '基础信息' }).parentElement!;
    expect(within(facts).getByRole('link', { name: /联盟/ }).getAttribute('href')).toBe(
      '/faction/469',
    );
    expect(within(facts).getAllByText('#72')).toHaveLength(2);
    // 上级阵营链接的中文段 + 阵营归属
    expect(within(facts).getAllByText('联盟')).toHaveLength(2);

    const baseRep = screen.getByRole('heading', { name: '初始声望' }).parentElement!;
    const raceRow = within(baseRep).getByRole('row', { name: /人类/ });
    expect(within(raceRow).getByText('人类 / 矮人 / 暗夜精灵 / 侏儒 / 德莱尼')).toBeTruthy();
    expect(within(raceRow).getByText('11000')).toBeTruthy();
    expect(within(raceRow).getByText('尊敬')).toBeTruthy();
    // 掩码 0 的槽位对全部种族生效，后三行同文
    const allRows = within(baseRep).getAllByRole('row', { name: /所有种族/ });
    expect(allRows).toHaveLength(3);
    expect(within(allRows[0]!).getByText('0')).toBeTruthy();
    expect(within(allRows[0]!).getByText('中立')).toBeTruthy();
  });
});

// ------------------------------------------------------------
// 专业
// ------------------------------------------------------------

describe('SkillListPage', () => {
  it('当接口返回专业与分类时应渲染分类侧栏与表格行', async () => {
    stubRoutes({
      '/skills/categories': SKILL_CATEGORIES,
      '/skills': pageOf([SKILL_164]),
    });

    renderAt('/skills?category=11', <SkillListPage />, '*');

    expect(await screen.findByText('共 1 个专业（第 1 / 1 页）')).toBeTruthy();

    const sidebar = await screen.findByRole('complementary', { name: '专业分类' });
    expect(within(sidebar).getByRole('button', { name: /^全部分类/ }).textContent).toMatch(/26$/);
    expect(
      within(sidebar).getByRole('button', { name: /^专业/ }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(within(sidebar).getByRole('button', { name: /^专业/ }).textContent).toMatch(/14$/);

    const row = within(screen.getByRole('table')).getByRole('row', { name: /锻造/ });
    expect(within(row).getByRole('link', { name: /锻造/ }).getAttribute('href')).toBe('/skill/164');
    expect(within(row).getByRole('link', { name: '专业' }).getAttribute('href')).toBe(
      '/skills?category=11',
    );
  });
});

describe('SkillDetailPage', () => {
  it('当专业存在时应渲染描述与通往法术列表的链接', async () => {
    stubRoutes({ '/skills/164': SKILL_164 });

    renderAt('/skill/164', <SkillDetailPage />, '/skill/:id');

    expect(await screen.findByRole('heading', { level: 1, name: '锻造' })).toBeTruthy();
    expect(screen.getByText('Blacksmithing')).toBeTruthy();
    expect(screen.getByText(SKILL_164.descriptionZh)).toBeTruthy();
    expect(screen.getByRole('link', { name: '查看该专业的法术列表 »' }).getAttribute('href')).toBe(
      '/spells?skillLineId=164',
    );
  });
});

// ------------------------------------------------------------
// 事件
// ------------------------------------------------------------

describe('EventListPage', () => {
  it('当接口返回事件列表时应渲染节日、描述与排期', async () => {
    stubRoutes({ '/events': pageOf(EVENT_ROWS) });

    renderAt('/events', <EventListPage />, '*');

    expect(await screen.findByText('共 2 个事件（第 1 / 1 页）')).toBeTruthy();

    const table = screen.getByRole('table');
    const lunarRow = within(table).getByRole('row', { name: /春节/ });
    expect(within(lunarRow).getByRole('link', { name: /春节/ }).getAttribute('href')).toBe(
      '/event/1',
    );
    expect(within(lunarRow).getByText('#141')).toBeTruthy();
    expect(within(lunarRow).getByText('庆祝农历新年。')).toBeTruthy();
    expect(within(lunarRow).getByText('每 7天 · 持续 1天')).toBeTruthy();

    const invasionRow = within(table).getByRole('row', { name: /天灾入侵/ });
    expect(within(invasionRow).getAllByText('—')).toHaveLength(2);
    expect(within(invasionRow).getByText('一次性事件')).toBeTruthy();
  });
});

describe('EventDetailPage', () => {
  it('当事件存在时应渲染排期基础信息与描述', async () => {
    stubRoutes({ '/events/1': EVENT_ROWS[0] });

    renderAt('/event/1', <EventDetailPage />, '/event/:id');

    expect(await screen.findByRole('heading', { level: 1, name: '春节' })).toBeTruthy();
    expect(screen.getByText('Lunar Festival')).toBeTruthy();
    expect(screen.getByText('庆祝农历新年。')).toBeTruthy();

    const facts = screen.getByRole('heading', { name: '基础信息' }).parentElement!;
    expect(within(facts).getAllByText('#1')).toHaveLength(2);
    expect(within(facts).getByText('#141')).toBeTruthy();
    expect(within(facts).getByText('7天')).toBeTruthy();
    expect(within(facts).getByText('1天')).toBeTruthy();
  });
});

// ------------------------------------------------------------
// 头衔
// ------------------------------------------------------------

describe('TitleListPage', () => {
  it('当接口返回头衔列表时应渲染男女称号与阵营', async () => {
    stubRoutes({ '/titles': pageOf(TITLE_ROWS) });

    renderAt('/titles', <TitleListPage />, '*');

    expect(await screen.findByText('共 2 个头衔（第 1 / 1 页）')).toBeTruthy();

    const table = screen.getByRole('table');
    const privateRow = within(table).getByRole('row', { name: /列兵/ });
    expect(within(privateRow).getByRole('link', { name: /列兵/ }).getAttribute('href')).toBe(
      '/title/1',
    );
    expect(within(privateRow).getAllByText('—')).toHaveLength(1);
    expect(within(privateRow).getByText('双方')).toBeTruthy();

    const justicarRow = within(table).getByRole('row', { name: /审判者/ });
    expect(within(justicarRow).getByText('女审判官')).toBeTruthy();
    expect(within(justicarRow).getByText('联盟')).toBeTruthy();
  });
});

describe('TitleDetailPage', () => {
  it('当头衔存在时应渲染男女称号、阵营与获得条件', async () => {
    stubRoutes({ '/titles/63': TITLE_DETAIL });

    renderAt('/title/63', <TitleDetailPage />, '/title/:id');

    expect(await screen.findByRole('heading', { level: 1, name: '审判者' })).toBeTruthy();
    expect(screen.getByText('Justicar')).toBeTruthy();

    const facts = screen.getByRole('heading', { name: '基础信息' }).parentElement!;
    expect(within(facts).getByText('女审判官')).toBeTruthy();
    expect(within(facts).getByText('联盟')).toBeTruthy();

    const source = screen.getByRole('heading', { name: '获得条件' }).parentElement!;
    expect(within(source).getByText('#279')).toBeTruthy();
    expect(within(source).getByText('1')).toBeTruthy();
  });
});

// ------------------------------------------------------------
// 货币
// ------------------------------------------------------------

describe('CurrencyListPage', () => {
  it('当接口返回货币与分类时应渲染分类侧栏与对应物品链接', async () => {
    stubRoutes({
      '/currencies/categories': CURRENCY_CATEGORIES,
      '/currencies': pageOf([
        CURRENCY_ROW,
        {
          ...CURRENCY_ROW,
          id: 2,
          itemId: 0,
          nameZh: '荣誉点数',
          nameEn: 'Honor Points',
          categoryId: null,
        },
      ]),
    });

    renderAt('/currencies', <CurrencyListPage />, '*');

    expect(await screen.findByText('共 2 种货币（第 1 / 1 页）')).toBeTruthy();

    const sidebar = await screen.findByRole('complementary', { name: '货币分类' });
    expect(within(sidebar).getByRole('button', { name: /^全部分类/ }).textContent).toMatch(/7$/);
    expect(within(sidebar).getByRole('button', { name: /^经典/ }).textContent).toMatch(/1$/);

    const table = screen.getByRole('table');
    const emblemRow = within(table).getByRole('row', { name: /英雄纹章/ });
    expect(
      within(emblemRow)
        .getByRole('link', { name: /英雄纹章/ })
        .getAttribute('href'),
    ).toBe('/currency/1');
    expect(within(emblemRow).getByRole('link', { name: '燃烧的远征' }).getAttribute('href')).toBe(
      '/currencies?category=2',
    );
    expect(within(emblemRow).getByRole('link', { name: '#40753' }).getAttribute('href')).toBe(
      '/item/40753',
    );

    const honorRow = within(table).getByRole('row', { name: /荣誉点数/ });
    expect(within(honorRow).getByText('—')).toBeTruthy();
  });
});

describe('CurrencyDetailPage', () => {
  it('当货币存在时应渲染分类、对应物品与描述', async () => {
    stubRoutes({ '/currencies/1': CURRENCY_ROW });

    renderAt('/currency/1', <CurrencyDetailPage />, '/currency/:id');

    expect(await screen.findByRole('heading', { level: 1, name: '英雄纹章' })).toBeTruthy();
    expect(screen.getByText('Emblem of Valor')).toBeTruthy();
    expect(screen.getByText(CURRENCY_ROW.descriptionZh)).toBeTruthy();

    const facts = screen.getByRole('heading', { name: '基础信息' }).parentElement!;
    expect(within(facts).getByRole('link', { name: '燃烧的远征' }).getAttribute('href')).toBe(
      '/currencies?category=2',
    );
    expect(within(facts).getByRole('link', { name: '#40753' }).getAttribute('href')).toBe(
      '/item/40753',
    );
  });
});

// ------------------------------------------------------------
// 详情页公共出口
// ------------------------------------------------------------

const DETAIL_CASES = [
  {
    name: '套装',
    path: '/item-set/831',
    route: '/item-set/:id',
    api: '/item-sets/831',
    element: <ItemSetDetailPage />,
    notFound: '未找到套装 #831。',
    back: '← 返回套装列表',
    backTo: '/item-sets',
  },
  {
    name: '成就',
    path: '/achievement/1288',
    route: '/achievement/:id',
    api: '/achievements/1288',
    element: <AchievementDetailPage />,
    notFound: '未找到成就 #1288。',
    back: '← 返回成就列表',
    backTo: '/achievements',
  },
  {
    name: '阵营',
    path: '/faction/72',
    route: '/faction/:id',
    api: '/factions/72',
    element: <FactionDetailPage />,
    notFound: '未找到阵营 #72。',
    back: '← 返回阵营列表',
    backTo: '/factions',
  },
  {
    name: '专业',
    path: '/skill/164',
    route: '/skill/:id',
    api: '/skills/164',
    element: <SkillDetailPage />,
    notFound: '未找到专业 #164。',
    back: '← 返回专业列表',
    backTo: '/skills',
  },
  {
    name: '事件',
    path: '/event/1',
    route: '/event/:id',
    api: '/events/1',
    element: <EventDetailPage />,
    notFound: '未找到事件 #1。',
    back: '← 返回事件列表',
    backTo: '/events',
  },
  {
    name: '头衔',
    path: '/title/63',
    route: '/title/:id',
    api: '/titles/63',
    element: <TitleDetailPage />,
    notFound: '未找到头衔 #63。',
    back: '← 返回头衔列表',
    backTo: '/titles',
  },
  {
    name: '货币',
    path: '/currency/1',
    route: '/currency/:id',
    api: '/currencies/1',
    element: <CurrencyDetailPage />,
    notFound: '未找到货币 #1。',
    back: '← 返回货币列表',
    backTo: '/currencies',
  },
];

const DETAIL_INVALID_PATHS: Readonly<Record<string, string>> = {
  套装: '/item-set/abc',
  成就: '/achievement/0',
  阵营: '/faction/-1',
  专业: '/skill/x',
  事件: '/event/12x',
  头衔: '/title/1.5',
  货币: '/currency/01',
};

describe('字典详情页公共出口', () => {
  it.each(DETAIL_CASES)(
    '当 $name 详情接口返回 404 时应提示未找到并给出返回列表链接',
    async ({ path, route, api, element, notFound, back, backTo }) => {
      stubRoutes({ [api]: NOT_FOUND });

      renderAt(path, element, route);

      expect(await screen.findByText(notFound)).toBeTruthy();
      expect(screen.getByRole('link', { name: back }).getAttribute('href')).toBe(backTo);
    },
  );

  it.each(DETAIL_CASES)(
    '当 $name 详情 URL 的 ID 非法时应提示无效且不请求接口',
    ({ name, path, route, element, back, backTo }) => {
      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      renderAt(DETAIL_INVALID_PATHS[name] ?? path, element, route);

      expect(screen.getByText('无效的 ID。')).toBeTruthy();
      expect(screen.getByRole('link', { name: back }).getAttribute('href')).toBe(backTo);
      expect(fetchSpy).not.toHaveBeenCalled();
    },
  );

  it.each(DETAIL_CASES)(
    '当 $name 详情接口返回 500 时应提示加载失败而非未找到',
    async ({ path, route, element }) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(
          async () => ({ ok: false, status: 500, json: async () => ({}) }) as unknown as Response,
        ),
      );

      renderAt(path, element, route);

      expect(await screen.findByText('加载详情失败，请稍后重试。')).toBeTruthy();
    },
  );
});
