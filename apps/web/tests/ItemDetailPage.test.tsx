import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CU_FLAGS } from '@acore-wowdb/shared';

import { ItemDetailPage } from '../src/features/items/pages/ItemDetailPage';
import { LocaleProvider } from '../src/lib/i18n';

function renderDetail(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LocaleProvider>
          <Routes>
            <Route path="/item/:id" element={<ItemDetailPage />} />
          </Routes>
        </LocaleProvider>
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
    // 链接文字 = 当前语言主名 + 另一语言副名
    expect(screen.getByRole('link', { name: '巫妖王The Lich King' }).getAttribute('href')).toBe(
      '/npc/39168',
    );
    expect(screen.getByText('20.99%')).toBeTruthy();
    expect(screen.getByRole('img', { name: '格罗萨格，白银之手骑士团圣剑' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/item=50730',
    );
    expect(screen.queryByRole('heading', { name: '同模型外观' })).toBeNull();
    expect(screen.queryByRole('heading', { name: '分解产物' })).toBeNull();
    // 商人 / 容器接口无数据时不渲染对应区块
    expect(screen.queryByRole('heading', { name: '出售于' })).toBeNull();
    expect(screen.queryByRole('heading', { name: '包含于' })).toBeNull();
    // 法术 / 配方接口无数据时不渲染对应区块
    expect(screen.queryByRole('heading', { name: '法术' })).toBeNull();
    expect(screen.queryByRole('heading', { name: '配方' })).toBeNull();
    expect(screen.queryByRole('heading', { name: '声音' })).toBeNull();
  });

  it('当物品有出售商人与容器来源时应渲染出售于与包含于区块', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/items/50730')) {
          return { ok: true, status: 200, json: async () => SAMPLE_DETAIL };
        }
        if (href.includes('/api/v1/items/50730/vendors')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              total: 1,
              page: 1,
              pageSize: 20,
              items: [
                {
                  creatureId: 2855,
                  nameZh: '阿拉玛尔',
                  nameEn: 'Aralos',
                  subNameZh: '军需官',
                  zoneId: 4395,
                  zoneNameZh: '达拉然',
                  honorPoints: 0,
                  arenaPoints: 0,
                  reqArenaRating: 0,
                  reqItems: [],
                  maxCount: 0,
                  incrTimeSec: 0,
                  buyPrice: 1234567,
                },
              ],
            }),
          };
        }
        if (href.includes('/api/v1/items/50730/contained-in')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              total: 1,
              page: 1,
              pageSize: 20,
              items: [
                {
                  itemId: 54536,
                  nameZh: '霍迪尔战利品袋',
                  nameEn: '',
                  icon: 'inv_misc_bag_10',
                  quality: 4,
                  itemLevel: 200,
                  dropChance: 50,
                  minCount: 1,
                  maxCount: 2,
                },
              ],
            }),
          };
        }
        if (href.includes('/api/v1/items/50730/sources')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ total: 0, page: 1, pageSize: 20, items: [] }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );

    renderDetail('/item/50730');

    expect(await screen.findByRole('heading', { name: '出售于' })).toBeTruthy();
    expect(screen.getByText('共 1 个商人')).toBeTruthy();
    expect(screen.getByRole('link', { name: /阿拉玛尔/ }).getAttribute('href')).toBe('/npc/2855');
    expect(screen.getByText('<军需官>')).toBeTruthy();
    expect(screen.getByRole('link', { name: '达拉然' }).getAttribute('href')).toBe('/zone/4395');
    expect(screen.getByText('123金45银67铜')).toBeTruthy();
    expect(screen.getByText('无限')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '包含于' })).toBeTruthy();
    expect(screen.getByText('共 1 个容器')).toBeTruthy();
    expect(screen.getByRole('link', { name: /霍迪尔战利品袋/ }).getAttribute('href')).toBe(
      '/item/54536',
    );
    expect(screen.getByText('50%')).toBeTruthy();
    expect(screen.getByText('1 - 2')).toBeTruthy();
  });

  it('当物品有分解产物与同模型时应渲染对应区块', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/items/49623')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ...SAMPLE_DETAIL,
              id: 49623,
              nameZh: '影之哀伤',
              nameEn: 'Shadowmourne',
              icon: 'inv_axe_113',
              quality: 5,
              detail: { ...SAMPLE_DETAIL.detail, disenchantId: 48, requiredDisenchantSkill: 375 },
            }),
          };
        }
        if (href.includes('/api/v1/items/49623/same-model')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              items: [
                {
                  id: 19019,
                  nameZh: '联盟试炼护符',
                  nameEn: 'Alliance Trial Talisman',
                  icon: 'inv_jewelry_trinket_04',
                  quality: 4,
                  itemLevel: 200,
                },
              ],
            }),
          };
        }
        if (href.includes('/api/v1/items/49623/disenchant')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              items: [
                {
                  itemId: 34335,
                  nameZh: '无模型测试物品',
                  icon: '',
                  quality: 2,
                  itemLevel: 1,
                  dropChance: 100,
                  minCount: 1,
                  maxCount: 3,
                  lootMode: 1,
                  isQuestRequired: false,
                  referenceChain: null,
                  conditionDesc: null,
                },
              ],
            }),
          };
        }
        if (href.includes('/api/v1/items/49623/sources')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ total: 0, page: 1, pageSize: 20, items: [] }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );

    renderDetail('/item/49623');

    expect(await screen.findByRole('heading', { name: '影之哀伤' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: '分解产物' })).toBeTruthy();
    expect(screen.getByText('需分解技能 375')).toBeTruthy();
    expect(screen.getByRole('link', { name: /无模型测试物品/ }).getAttribute('href')).toBe(
      '/item/34335',
    );
    expect(screen.getByText('100%')).toBeTruthy();
    expect(screen.getByText('1 - 3')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '同模型外观' })).toBeTruthy();
    expect(screen.getByText('共 1 件')).toBeTruthy();
    expect(screen.getByRole('link', { name: /联盟试炼护符/ }).getAttribute('href')).toBe(
      '/item/19019',
    );
    expect(screen.getByText('装等 200')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/item=49623',
    );
  });

  it('当物品关联法术与配方时应渲染施放 / 教会法术与制作配方区块', async () => {
    const SPELL_REF = {
      id: 1001,
      nameZh: '火焰强化',
      nameEn: 'Fire Empowerment',
      rankZh: '',
      icon: 'spell_fire_flamebolt',
      categoryType: 3,
      schoolMask: 4,
      spellLevel: 60,
    };
    const RECIPE_REF = {
      id: 2001,
      nameZh: '锻造：影之哀伤',
      nameEn: 'Smithing: Shadowmourne',
      rankZh: '',
      icon: 'inv_axe_113',
      categoryType: 3,
      schoolMask: 1,
      spellLevel: 80,
      skillLineId: 164,
      skillLineNameZh: '锻造',
      skillLineNameEn: 'Blacksmithing',
      reqSkillValue: 400,
      productItemId: 49623,
      productCount: 1,
      orangeLevel: 400,
      yellowLevel: 415,
      greenLevel: 430,
      grayLevel: 445,
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/items/49623')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ...SAMPLE_DETAIL,
              id: 49623,
              nameZh: '影之哀伤',
              nameEn: 'Shadowmourne',
            }),
          };
        }
        if (href.includes('/api/v1/items/49623/spells')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              casts: [{ trigger: 0, spell: SPELL_REF }],
              teaches: [{ ...SPELL_REF, id: 1002, nameZh: '寒冰护体', nameEn: 'Ice Barrier' }],
            }),
          };
        }
        if (href.includes('/api/v1/items/49623/recipes')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              craftedBy: [
                {
                  ...RECIPE_REF,
                  reagents: [
                    {
                      itemId: 12345,
                      nameZh: '源质锭',
                      nameEn: 'Elementium Bar',
                      icon: 'inv_ingot_07',
                      quality: 4,
                      count: 4,
                    },
                  ],
                },
              ],
              reagentFor: [
                {
                  ...RECIPE_REF,
                  id: 2002,
                  nameZh: '锻造：暗影碎片',
                  nameEn: 'Smithing: Shadow Shard',
                  productItemId: 999,
                  productCount: 2,
                },
              ],
            }),
          };
        }
        if (href.includes('/api/v1/items/49623/sources')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ total: 0, page: 1, pageSize: 20, items: [] }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );

    renderDetail('/item/49623');

    expect(await screen.findByRole('heading', { name: '法术' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '施放法术' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /火焰强化/ }).getAttribute('href')).toBe('/spell/1001');
    expect(screen.getByText('触发方式')).toBeTruthy();
    expect(screen.getByText('使用')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '教会法术' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /寒冰护体/ }).getAttribute('href')).toBe('/spell/1002');

    expect(screen.getByRole('heading', { name: '配方' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '可制作该物品' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /锻造：影之哀伤/ }).getAttribute('href')).toBe(
      '/spell/2001',
    );
    expect(screen.getAllByText('锻造（400）')).toHaveLength(2);
    expect(screen.getByText('橙 400 · 黄 415 · 绿 430 · 灰 445')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '材料' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /源质锭/ }).getAttribute('href')).toBe('/item/12345');
    expect(screen.getByText('×4')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '使用该物品的配方' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /锻造：暗影碎片/ }).getAttribute('href')).toBe(
      '/spell/2002',
    );
    expect(screen.getByText('产出 #999 ×2')).toBeTruthy();
  });

  it('当物品属于套装时应渲染所属套装区与加成列表', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.includes('/api/v1/items/45362/item-set')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              itemSet: {
                id: 831,
                nameZh: '圣光使徒战甲',
                nameEn: 'Lightbringer Battlegear',
                classMask: 2,
                setType: 'tier',
                minItemLevel: 200,
                maxItemLevel: 219,
                pieceCount: 5,
                requiredSkillId: 0,
                requiredSkillRank: 0,
                pieces: [],
                bonuses: [
                  {
                    threshold: 2,
                    spellId: 67914,
                    spellNameZh: '套装加成：圣光闪现',
                    spellNameEn: '',
                    spellIcon: 'spell_holy_flashheal',
                    spellDescriptionZh: '使你的圣光闪现法术恢复的生命值提高5%。',
                  },
                ],
              },
            }),
          };
        }
        if (href.endsWith('/api/v1/items/45362')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ...SAMPLE_DETAIL,
              id: 45362,
              nameZh: '圣光使徒头盔',
              nameEn: 'Lightbringer Faceguard',
              itemSetId: 831,
            }),
          };
        }
        if (href.includes('/api/v1/items/45362/sources')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ total: 0, page: 1, pageSize: 20, items: [] }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );

    renderDetail('/item/45362');

    expect(await screen.findByRole('heading', { name: '所属套装' })).toBeTruthy();
    expect(screen.getByRole('link', { name: '查看套装 »' }).getAttribute('href')).toBe(
      '/item-set/831',
    );
    // 基础信息里的套装事实 + 套装区名称，两处都链接到套装详情
    const setLinks = screen.getAllByRole('link', { name: /圣光使徒战甲/ });
    expect(setLinks).toHaveLength(2);
    for (const link of setLinks) expect(link.getAttribute('href')).toBe('/item-set/831');
    expect(screen.getByText('5 件')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '套装效果' })).toBeTruthy();
    expect(screen.getByText('（2）件')).toBeTruthy();
    expect(screen.getByRole('link', { name: /套装加成：圣光闪现/ }).getAttribute('href')).toBe(
      '/spell/67914',
    );
    expect(screen.getByText('使你的圣光闪现法术恢复的生命值提高5%。')).toBeTruthy();
  });

  it('当物品带弃用位时应显示已禁用徽章且不重复显示占位徽章', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        if (String(url).endsWith('/api/v1/items/50730')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              ...SAMPLE_DETAIL,
              cuFlags:
                CU_FLAGS.SERVER_DISABLED | CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      }),
    );

    renderDetail('/item/50730');

    expect(await screen.findByText('已禁用')).toBeTruthy();
    expect(screen.getByText('无掉落来源 / 可能绝版')).toBeTruthy();
    expect(screen.queryByText('占位或内部项')).toBeNull();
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
