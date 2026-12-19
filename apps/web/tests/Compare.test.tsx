import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppShell } from '../src/app/AppShell';
import { CompareToggleButton } from '../src/components/CompareToggleButton';
import { CompareTray } from '../src/components/CompareTray';
import { ItemComparePage } from '../src/features/items/pages/ItemComparePage';
import { ItemListPage } from '../src/features/items/pages/ItemListPage';
import {
  addCompareItem,
  clearCompare,
  COMPARE_STORAGE_KEY,
  compareAddStatus,
  getCompareItems,
  setCompareBaseline,
  toggleCompareItem,
  type CompareItem,
} from '../src/lib/compare';
import { LocaleProvider } from '../src/lib/i18n';

function makeEntry(id: number, inventoryType: number, nameZh = `物品${id}`): CompareItem {
  return {
    id,
    nameZh,
    nameEn: `Item ${id}`,
    icon: 'inv_sword_01',
    quality: 4,
    inventoryType,
  };
}

function makeDetail(options: {
  readonly id: number;
  readonly nameZh?: string;
  readonly itemLevel: number;
  readonly str: number;
  readonly socketBonusSpellId?: number;
}) {
  return {
    id: options.id,
    nameZh: options.nameZh ?? `物品${options.id}`,
    nameEn: `Item ${options.id}`,
    descriptionZh: '',
    descriptionEn: '',
    icon: 'inv_sword_01',
    displayId: 1,
    quality: 4,
    itemClass: 4,
    itemSubclass: 4,
    inventoryType: 5,
    itemLevel: options.itemLevel,
    requiredLevel: 80,
    bonding: 1,
    allowableClassMask: -1,
    allowableRaceMask: -1,
    itemSetId: null,
    sourceMask: 0,
    armor: 1000,
    dps: null,
    delay: 0,
    stats: {
      str: options.str,
      agi: 0,
      sta: 0,
      int: 0,
      spi: 0,
      sp: 0,
      ap: 0,
      crit: 0,
      haste: 0,
      hit: 0,
      arp: 0,
      resil: 0,
    },
    cuFlags: 0,
    detail: {
      buyPrice: 0,
      buyCount: 1,
      sellPrice: 0,
      stackable: 1,
      maxCount: 0,
      containerSlots: 0,
      flags: 0,
      flagsExtra: 0,
      material: 1,
      maxDurability: 100,
      durationMs: 0,
      requiredSkillId: 0,
      requiredSkillRank: 0,
      requiredSpellId: 0,
      requiredHonorRank: 0,
      requiredReputationFaction: 0,
      requiredReputationRank: 0,
      requiredDisenchantSkill: -1,
      disenchantId: 0,
      lockId: 0,
      startQuestId: 0,
      itemLimitCategoryId: 0,
      holidayId: 0,
      randomPropertyId: 0,
      randomSuffixId: 0,
      gemPropertiesId: 0,
      socketBonusSpellId: options.socketBonusSpellId ?? 0,
      sockets: [],
      spells: [],
      statList: [{ type: 4, value: options.str }],
      weapon: null,
      resistances: null,
    },
  };
}

function renderCompare(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LocaleProvider>
          <Routes>
            <Route path="/compare" element={<ItemComparePage />} />
          </Routes>
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  clearCompare();
  vi.unstubAllGlobals();
});

describe('对比栏 store', () => {
  it('当加入同槽位物品时应追加并持久化到 localStorage', () => {
    expect(addCompareItem(makeEntry(1, 5))).toBe('added');
    expect(addCompareItem(makeEntry(2, 5))).toBe('added');
    expect(getCompareItems().map((item) => item.id)).toEqual([1, 2]);
    const stored = JSON.parse(window.localStorage.getItem(COMPARE_STORAGE_KEY) ?? '[]') as {
      id: number;
    }[];
    expect(stored.map((item) => item.id)).toEqual([1, 2]);
    expect(addCompareItem(makeEntry(1, 5))).toBe('exists');
  });

  it('当加入不同槽位物品时应以新物品重置对比栏', () => {
    addCompareItem(makeEntry(1, 5));
    expect(compareAddStatus(getCompareItems(), makeEntry(2, 10))).toBe('replaced');
    expect(addCompareItem(makeEntry(2, 10))).toBe('replaced');
    expect(getCompareItems().map((item) => item.id)).toEqual([2]);
  });

  it('当对比栏已满 4 件时应拒绝再加入并返回 full', () => {
    for (const id of [1, 2, 3, 4]) addCompareItem(makeEntry(id, 5));
    expect(compareAddStatus(getCompareItems(), makeEntry(5, 5))).toBe('full');
    expect(addCompareItem(makeEntry(5, 5))).toBe('full');
    expect(getCompareItems()).toHaveLength(4);
  });

  it('当切换对照项或调整基准时应正确增删与置顶', () => {
    const first = makeEntry(1, 5);
    const second = makeEntry(2, 5);
    expect(toggleCompareItem(first)).toBe('added');
    expect(toggleCompareItem(second)).toBe('added');
    setCompareBaseline(2);
    expect(getCompareItems().map((item) => item.id)).toEqual([2, 1]);
    expect(toggleCompareItem(first)).toBe('removed');
    expect(getCompareItems().map((item) => item.id)).toEqual([2]);
    clearCompare();
    expect(getCompareItems()).toEqual([]);
  });
});

describe('对比栏组件与列表入口', () => {
  it('当物品列表点击对比按钮时应出现对比栏并可进入对比页', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          total: 1,
          page: 1,
          pageSize: 20,
          items: [
            {
              id: 49623,
              nameZh: '影之哀伤',
              nameEn: 'Shadowmourne',
              icon: 'inv_axe_113',
              quality: 5,
              itemClass: 2,
              itemSubclass: 1,
              inventoryType: 17,
              itemLevel: 284,
              requiredLevel: 80,
            },
          ],
        }),
      })) as unknown as typeof fetch,
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/items']}>
          <LocaleProvider>
            <AppShell>
              <ItemListPage />
            </AppShell>
          </LocaleProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // 全仓并行跑测时整页 AppShell + 列表首渲染可能超过 findByRole 默认 1s
    const button = await screen.findByRole('button', { name: '对比 影之哀伤' }, { timeout: 3000 });
    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');

    const tray = screen.getByRole('region', { name: '对比栏' });
    expect(tray.textContent).toContain('对比栏 1/4');
    const startLink = screen.getByRole('link', { name: /开始对比/ });
    expect(startLink.getAttribute('href')).toBe('/compare?ids=49623');

    fireEvent.click(screen.getByRole('button', { name: '移除 影之哀伤' }));
    expect(screen.queryByRole('region', { name: '对比栏' })).toBeNull();
  });

  it('当对比栏已有物品时可单独渲染并清空', () => {
    addCompareItem(makeEntry(1, 5));
    render(
      <MemoryRouter>
        <LocaleProvider>
          <CompareTray />
        </LocaleProvider>
      </MemoryRouter>,
    );
    expect(screen.getByRole('region', { name: '对比栏' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /清空/ }));
    expect(getCompareItems()).toEqual([]);
  });

  it('当对比按钮已满员时应禁用并提示上限', () => {
    for (const id of [1, 2, 3, 4]) addCompareItem(makeEntry(id, 5));
    render(
      <MemoryRouter>
        <LocaleProvider>
          <CompareToggleButton item={makeEntry(5, 5, '新物品')} />
        </LocaleProvider>
      </MemoryRouter>,
    );
    const button = screen.getByRole('button', { name: '对比 新物品' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute('title')).toBe('最多同时对比 4 件装备');
  });
});

describe('ItemComparePage', () => {
  it('当没有 ids 时应显示空态与浏览物品入口', () => {
    renderCompare('/compare');
    expect(screen.getByText('还没有待对比的物品')).toBeTruthy();
    const browse = screen.getByRole('link', { name: '浏览物品' });
    expect(browse.getAttribute('href')).toBe('/items');
  });

  it('当加载多件装备时应渲染对比表与相对基准的差值', async () => {
    const fetchMock = vi.fn(async (url: URL) => {
      const href = String(url);
      if (href.endsWith('/api/v1/items/1')) {
        return {
          ok: true,
          status: 200,
          json: async () => makeDetail({ id: 1, nameZh: '旧护手', itemLevel: 200, str: 100 }),
        } as unknown as Response;
      }
      if (href.endsWith('/api/v1/items/2')) {
        return {
          ok: true,
          status: 200,
          json: async () =>
            makeDetail({
              id: 2,
              nameZh: '新护手',
              itemLevel: 220,
              str: 150,
              socketBonusSpellId: 3312,
            }),
        } as unknown as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCompare('/compare?ids=1,2');

    expect((await screen.findAllByText('装备对比')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('旧护手')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('新护手')).length).toBeGreaterThan(0);
    expect(screen.getByText('基础信息')).toBeTruthy();
    expect(screen.getAllByText('属性').length).toBeGreaterThan(0);
    // 物品等级 200 → 220 差值 +20；力量 100 → 150 差值 +50
    expect(screen.getByText('(+20)')).toBeTruthy();
    expect(screen.getByText('(+50)')).toBeTruthy();
    expect(screen.getByText('法术 #3312')).toBeTruthy();
    expect(screen.getByText('基准')).toBeTruthy();
  });

  it('当只提供非法或重复 ids 时应忽略并只请求合法物品', async () => {
    const fetchMock = vi.fn(async (url: URL) => {
      const href = String(url);
      if (href.endsWith('/api/v1/items/1')) {
        return {
          ok: true,
          status: 200,
          json: async () => makeDetail({ id: 1, nameZh: '唯一物品', itemLevel: 200, str: 100 }),
        } as unknown as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
    });
    vi.stubGlobal('fetch', fetchMock);

    renderCompare('/compare?ids=abc,0,1,1,-5');

    expect(await screen.findByText('唯一物品')).toBeTruthy();
    const itemCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/v1/items/'),
    );
    expect(itemCalls).toHaveLength(1);
  });

  it('当部分物品加载失败时应提示失败项并仍渲染已加载对比', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/items/1')) {
          return {
            ok: true,
            status: 200,
            json: async () => makeDetail({ id: 1, nameZh: '可用物品', itemLevel: 200, str: 100 }),
          } as unknown as Response;
        }
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
      }),
    );

    renderCompare('/compare?ids=1,999999');

    expect(await screen.findByText('部分物品加载失败：')).toBeTruthy();
    expect(screen.getByText('物品 #999999 加载失败')).toBeTruthy();
    expect(screen.getByText('可用物品')).toBeTruthy();
  });

  it('当全部物品加载失败时应显示失败态并可重试', async () => {
    const fetchMock = vi.fn(
      async () => ({ ok: false, status: 500, json: async () => ({}) }) as unknown as Response,
    );
    vi.stubGlobal('fetch', fetchMock);

    renderCompare('/compare?ids=1,2');

    expect(await screen.findByText('对比物品加载失败')).toBeTruthy();
    const retryButton = screen.getByRole('button', { name: /重试/ });
    const before = fetchMock.mock.calls.length;
    fireEvent.click(retryButton);
    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(before);
    });
  });
});
