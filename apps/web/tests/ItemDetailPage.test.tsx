import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ItemDetailPage } from '../src/features/items/pages/ItemDetailPage';

function renderDetail(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/item/:id" element={<ItemDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_DETAIL = {
  id: 50730,
  nameZh: '格罗萨格，白银之手骑士团圣剑',
  nameEn: 'Glorenzelg, High-Blade of the Silver Hand',
  descriptionZh: '',
  descriptionEn: '',
  icon: 'inv_sword_153',
  displayId: 65000,
  quality: 4,
  itemClass: 2,
  itemSubclass: 8,
  inventoryType: 17,
  itemLevel: 284,
  requiredLevel: 80,
  bonding: 1,
  allowableClassMask: -1,
  allowableRaceMask: -1,
  itemSetId: null,
  sourceMask: 1,
  armor: 0,
  dps: 344.17,
  delay: 3600,
  stats: {
    str: 198,
    agi: 0,
    sta: 222,
    int: 0,
    spi: 0,
    sp: 0,
    ap: 0,
    crit: 122,
    haste: 0,
    hit: 0,
    arp: 0,
    resil: 0,
  },
  cuFlags: 0,
  detail: {
    buyPrice: 0,
    buyCount: 1,
    sellPrice: 412345,
    stackable: 1,
    maxCount: 0,
    containerSlots: 0,
    flags: 0,
    flagsExtra: 0,
    material: 1,
    maxDurability: 120,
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
    socketBonusSpellId: 0,
    sockets: [],
    spells: [],
    statList: [
      { type: 4, value: 198 },
      { type: 7, value: 222 },
      { type: 32, value: 122 },
    ],
    weapon: { damages: [{ min: 929, max: 1549, type: 0 }], delay: 3600 },
    resistances: null,
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ItemDetailPage', () => {
  it('当物品存在时应渲染基础信息、游戏内浮窗预览与生物掉落来源', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/items/50730')) {
          return { ok: true, status: 200, json: async () => SAMPLE_DETAIL };
        }
        if (href.includes('/api/v1/items/50730/sources')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              total: 1,
              page: 1,
              pageSize: 20,
              items: [
                {
                  sourceType: 'drop',
                  refType: 'creature',
                  refId: 39168,
                  difficultyTag: '',
                  zoneId: null,
                  dropChance: 20.99,
                  refNameZh: '巫妖王',
                  refNameEn: 'The Lich King',
                  refLevel: 83,
                },
              ],
            }),
          };
        }
        if (href.includes('/api/v1/tooltip/item/50730')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              key: 'item:50730',
              entityType: 'item',
              id: 50730,
              nameZh: '格罗萨格，白银之手骑士团圣剑',
              nameEn: 'Glorenzelg, High-Blade of the Silver Hand',
              quality: 4,
              icon: 'inv_sword_153',
              lines: [{ text: '物品等级 284', color: '#ffd100' }],
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );

    renderDetail('/item/50730');

    expect(
      await screen.findByRole('heading', { name: '格罗萨格，白银之手骑士团圣剑' }),
    ).toBeTruthy();
    expect(screen.getByText('344.17')).toBeTruthy();
    expect(screen.getByText('41金23银45铜')).toBeTruthy();
    expect(await screen.findByText('物品等级 284')).toBeTruthy();
    expect(await screen.findByText('巫妖王')).toBeTruthy();
    expect(screen.getByRole('link', { name: '巫妖王' }).getAttribute('href')).toBe('/npc/39168');
    expect(screen.getByText('20.99%')).toBeTruthy();
    expect(screen.getByRole('img', { name: '格罗萨格，白银之手骑士团圣剑' })).toBeTruthy();
  });

  it('当物品不存在返回 404 时应展示未找到提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })),
    );

    renderDetail('/item/9999999');

    expect(await screen.findByText('未找到物品 #9999999。')).toBeTruthy();
  });

  it('当 URL 中的物品 ID 非法时不发请求并提示无效 ID', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    renderDetail('/item/not-a-number');

    expect(screen.getByText('无效的物品 ID。')).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
