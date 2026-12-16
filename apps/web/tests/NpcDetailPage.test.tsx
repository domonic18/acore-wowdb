import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NpcDetailPage } from '../src/features/npcs/pages/NpcDetailPage';
import { LocaleProvider } from '../src/lib/i18n';

function renderDetail(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LocaleProvider>
          <Routes>
            <Route path="/npc/:id" element={<NpcDetailPage />} />
          </Routes>
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_DETAIL = {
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
  side: 2,
  npcFlags: 0x1,
  zoneId: 4812,
  baseCreatureId: null,
  difficultyIds: [36853],
  isBoss: true,
  cuFlags: 0,
  spawnZones: [{ id: 4812, nameZh: '冰冠堡垒', nameEn: 'Icecrown Citadel' }],
  detail: {
    typeNameZh: '野兽',
    familyNameZh: '龙类',
    factionNameZh: '',
    reaction: { alliance: 'friendly', horde: 'hostile' },
    unitClass: 1,
    unitFlags: 0,
    unitFlags2: 0,
    typeFlags: 4,
    flagsExtra: 0,
    lootId: 30641,
    pickpocketLootId: 0,
    skinLootId: 0,
    minGold: 0,
    maxGold: 1234567,
    healthModifier: 1250,
    manaModifier: 1,
    armorModifier: 1,
    damageModifier: 1,
    baseAttackTime: 2000,
    rangeAttackTime: 0,
    speedWalk: 1,
    speedRun: 1.14286,
  },
  sounds: [
    {
      soundId: 133,
      name: 'SindragosaGreeting',
      soundType: 17,
      activity: 'greeting',
      source: 'npc_sounds',
      files: [
        {
          slot: 1,
          path: 'Sound\\NPC\\SindragosaGreeting.wav',
          key: 'sound/npc/sindragosagreeting',
        },
      ],
    },
  ],
};

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

function notFound(): Response {
  return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('NpcDetailPage', () => {
  it('当 NPC 存在时应渲染基础信息（阵营 / 反应 / 位置）、浮窗预览、难度变体、掉落与刷新点', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        urls.push(href);
        if (href.includes('/api/v1/npcs/30641/drops')) {
          return jsonResponse({
            total: 2,
            page: 1,
            pageSize: 20,
            items: [
              {
                itemId: 49623,
                nameZh: '影之哀伤',
                icon: 'inv_axe_113',
                quality: 5,
                itemLevel: 284,
                dropChance: 33.33,
                minCount: 1,
                maxCount: 1,
                lootMode: 1,
                isQuestRequired: false,
                referenceChain: null,
                conditionDesc: null,
              },
              {
                itemId: 52001,
                nameZh: '冰霜之痕',
                icon: 'inv_misc_note_01',
                quality: 1,
                itemLevel: 1,
                dropChance: 100,
                minCount: 1,
                maxCount: 3,
                lootMode: 3,
                isQuestRequired: true,
                referenceChain: null,
                conditionDesc: null,
              },
            ],
          });
        }
        if (href.includes('/api/v1/npcs/30641/spawns')) {
          return jsonResponse({
            total: 1,
            page: 1,
            pageSize: 20,
            items: [
              {
                id: 1,
                guid: 1001,
                mapId: 631,
                zoneId: 4812,
                zoneNameZh: '冰冠堡垒',
                zoneNameEn: 'Icecrown Citadel',
                floor: 0,
                worldX: 4413.5,
                worldY: 2211.2,
                worldZ: 330.1,
                respawnSec: 604800,
                spawnMask: 1,
                phaseMask: 1,
              },
            ],
          });
        }
        if (href.includes('/api/v1/tooltip/npc/30641')) {
          return jsonResponse({
            key: 'npc:30641',
            entityType: 'npc',
            id: 30641,
            nameZh: '辛达苟萨',
            nameEn: 'Sindragosa',
            quality: -1,
            icon: '',
            lines: [
              { text: '冰霜女王', color: '#ffd100' },
              { text: '等级 80 - 83', color: '#ffffff' },
              { text: '世界首领', color: '#ff2020' },
              { text: '首领', color: '#ffd100' },
            ],
          });
        }
        if (href.endsWith('/api/v1/npcs/30641')) {
          return jsonResponse(SAMPLE_DETAIL);
        }
        return notFound();
      }),
    );

    renderDetail('/npc/30641');

    expect(await screen.findByRole('heading', { name: '辛达苟萨' })).toBeTruthy();

    // 面包屑与「NPC ID」事实行都渲染 #30641
    expect(screen.getAllByText('#30641')).toHaveLength(2);
    expect(screen.getByText('战士')).toBeTruthy();
    expect(screen.getByText('#16')).toBeTruthy();
    expect(screen.getByText('#29667')).toBeTruthy();
    expect(screen.getByText('对话')).toBeTruthy();
    expect(screen.getByText('部落')).toBeTruthy();
    expect(screen.getByText('对联盟 友善 / 对部落 敌对')).toBeTruthy();

    // 位置行与刷新点表格都把区域渲染为站内链接（英文名作副标）
    expect(screen.getAllByText('冰冠堡垒')).toHaveLength(2);
    expect(screen.getAllByText('Icecrown Citadel')).toHaveLength(2);
    for (const link of screen.getAllByRole('link', { name: '冰冠堡垒Icecrown Citadel' })) {
      expect(link.getAttribute('href')).toBe('/zone/4812');
    }

    expect(screen.getByText('1250')).toBeTruthy();
    expect(screen.getByText('2.00 秒')).toBeTruthy();
    expect(screen.getByText('0铜 - 123金45银67铜')).toBeTruthy();

    expect(screen.getByRole('link', { name: '难度变体 #36853' }).getAttribute('href')).toBe(
      '/npc/36853',
    );

    // 浮窗预览加载后：「首领」= 头部徽章 + 浮窗行
    expect(await screen.findByText('等级 80 - 83')).toBeTruthy();
    expect(screen.getAllByText('首领')).toHaveLength(2);

    expect(screen.getByText('共 2 条掉落记录')).toBeTruthy();
    expect(screen.getByRole('link', { name: /影之哀伤/ }).getAttribute('href')).toBe('/item/49623');
    expect(screen.getByText('33.33%')).toBeTruthy();
    expect(screen.getByText('100%')).toBeTruthy();
    expect(screen.getByText('1 - 3')).toBeTruthy();
    expect(screen.getByText('任务物品')).toBeTruthy();

    expect(screen.getByText('共 1 个刷新点')).toBeTruthy();
    expect(screen.getByText('#631')).toBeTruthy();
    expect(screen.getByText('4413.5, 2211.2, 330.1')).toBeTruthy();
    expect(screen.getByText('7天')).toBeTruthy();

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/npc=30641',
    );
    expect(screen.getByRole('button', { name: '链接' })).toBeTruthy();

    // 内嵌声音区：声音链接、活动 / 来源标签与文件路径
    expect(screen.getByRole('heading', { name: '声音' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'SindragosaGreeting' }).getAttribute('href')).toBe(
      '/sound/133',
    );
    expect(screen.getByText('问候')).toBeTruthy();
    expect(screen.getByText('来源：NPC 语音')).toBeTruthy();
    expect(screen.getByText('Sound\\NPC\\SindragosaGreeting.wav')).toBeTruthy();

    // 非商人 NPC 不渲染「出售」区，也不请求 /sells
    expect(screen.queryByText('出售')).toBeNull();
    expect(urls.some((href) => href.includes('/sells'))).toBe(false);
  });

  it('当界面语言为英文且区域有英文名时位置行应优先显示英文名', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (
          href.includes('/tooltip') ||
          href.includes('/drops') ||
          href.includes('/spawns') ||
          href.includes('/quests') ||
          href.includes('/trains')
        ) {
          return notFound();
        }
        return jsonResponse(SAMPLE_DETAIL);
      }),
    );
    renderDetail('/npc/30641?locale=0');

    expect(await screen.findByRole('link', { name: 'Icecrown Citadel冰冠堡垒' })).toBeTruthy();
  });

  it('当 NPC 为商人时应请求并渲染出售商品的价格 / 库存 / 补货', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.includes('/api/v1/npcs/30641/sells')) {
          return jsonResponse({
            total: 2,
            page: 1,
            pageSize: 20,
            items: [
              {
                id: 0,
                honorPoints: 0,
                arenaPoints: 0,
                reqArenaRating: 0,
                reqItems: [],
                itemId: 4306,
                nameZh: '狮心盾',
                icon: 'inv_shield_06',
                quality: 3,
                itemLevel: 60,
                buyPrice: 1234567,
                maxCount: 0,
                incrTimeSec: 3600,
              },
              {
                id: 15,
                honorPoints: 2000,
                arenaPoints: 0,
                reqArenaRating: 2200,
                reqItems: [{ itemId: 1, count: 1 }],
                itemId: 43100,
                nameZh: '残酷角斗士的徽记',
                quality: 4,
                itemLevel: 200,
                buyPrice: 0,
                maxCount: 5,
                incrTimeSec: 0,
              },
            ],
          });
        }
        if (href.endsWith('/api/v1/npcs/30641')) {
          return jsonResponse({ ...SAMPLE_DETAIL, npcFlags: 0x80 | 0x1, difficultyIds: [] });
        }
        return notFound();
      }),
    );

    renderDetail('/npc/30641');

    expect(await screen.findByText('共 2 件商品')).toBeTruthy();
    expect(screen.getByRole('link', { name: /狮心盾/ }).getAttribute('href')).toBe('/item/4306');
    expect(screen.getByText('123金45银67铜')).toBeTruthy();
    expect(screen.getByText('无限')).toBeTruthy();
    expect(screen.getByText('1小时')).toBeTruthy();

    expect(screen.getByText('荣誉 2000')).toBeTruthy();
    expect(screen.getByText('个人评级 2200')).toBeTruthy();
    expect(screen.getByText('×1')).toBeTruthy();
    expect(screen.getByRole('link', { name: '#1' }).getAttribute('href')).toBe('/item/1');
    expect(screen.getByText('5')).toBeTruthy();
  });

  it('当 NPC 为训练师时应在现有区块间渲染训练法术表', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.includes('/api/v1/npcs/30641/trains')) {
          return jsonResponse({
            trainerType: 0,
            requirement: 1,
            greetingZh: '训练师问候',
            spells: [
              {
                id: 133,
                nameZh: '火球术',
                nameEn: 'Fireball',
                rankZh: '等级 1',
                icon: 'spell_fire_flamebolt',
                categoryType: 1,
                schoolMask: 4,
                spellLevel: 1,
                skillLineId: 0,
                cost: 12345,
                reqSkillId: 0,
                reqSkillValue: 0,
                reqLevel: 0,
                reqAbilities: [],
              },
              {
                id: 116,
                nameZh: '寒冰箭',
                nameEn: 'Frostbolt',
                rankZh: '',
                icon: 'spell_frost_frostbolt02',
                categoryType: 1,
                schoolMask: 16,
                spellLevel: 4,
                skillLineId: 0,
                cost: 0,
                reqSkillId: 171,
                reqSkillValue: 50,
                reqLevel: 10,
                reqAbilities: [133, 168],
              },
            ],
          });
        }
        if (href.endsWith('/api/v1/npcs/30641')) {
          return jsonResponse(SAMPLE_DETAIL);
        }
        return notFound();
      }),
    );

    renderDetail('/npc/30641');

    expect(await screen.findByRole('heading', { name: /训练/ })).toBeTruthy();
    expect(screen.getByText('职业训练师')).toBeTruthy();
    expect(screen.getByText('训练师问候')).toBeTruthy();
    expect(screen.getByText('共 2 个法术')).toBeTruthy();

    expect(screen.getByRole('link', { name: /火球术/ }).getAttribute('href')).toBe('/spell/133');
    expect(screen.getByText('1金23银45铜')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
    expect(screen.getByText('#171 (50)')).toBeTruthy();
    expect(screen.getAllByText('#133').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('#133, #168')).toBeTruthy();
    expect(screen.getByRole('link', { name: /寒冰箭/ }).getAttribute('href')).toBe('/spell/116');
  });

  it('当 NPC 不存在返回 404 时应展示未找到提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => notFound()),
    );

    renderDetail('/npc/9999999');

    expect(await screen.findByText('未找到 NPC #9999999。')).toBeTruthy();
  });

  it('当 URL 中的 NPC ID 非法时不发请求并提示无效 ID', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    renderDetail('/npc/not-a-number');

    expect(screen.getByText('无效的 NPC ID。')).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
