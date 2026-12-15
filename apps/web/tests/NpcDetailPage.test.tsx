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
  npcFlags: 0x1,
  zoneId: 4812,
  baseCreatureId: null,
  difficultyIds: [36853],
  isBoss: true,
  cuFlags: 0,
  detail: {
    typeNameZh: '野兽',
    familyNameZh: '龙类',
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
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('NpcDetailPage', () => {
  it('当 NPC 存在时应渲染基础信息、浮窗预览、难度变体、掉落与刷新点', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.includes('/api/v1/npcs/30641/drops')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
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
            }),
          } as unknown as Response;
        }
        if (href.includes('/api/v1/npcs/30641/spawns')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              total: 1,
              page: 1,
              pageSize: 20,
              items: [
                {
                  id: 1,
                  guid: 1001,
                  mapId: 631,
                  zoneId: 4812,
                  floor: 0,
                  worldX: 4413.5,
                  worldY: 2211.2,
                  worldZ: 330.1,
                  respawnSec: 604800,
                  spawnMask: 1,
                  phaseMask: 1,
                },
              ],
            }),
          } as unknown as Response;
        }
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
              lines: [
                { text: '冰霜女王', color: '#ffd100' },
                { text: '等级 80 - 83', color: '#ffffff' },
                { text: '世界首领', color: '#ff2020' },
                { text: '首领', color: '#ffd100' },
              ],
            }),
          } as unknown as Response;
        }
        if (href.endsWith('/api/v1/npcs/30641')) {
          return { ok: true, status: 200, json: async () => SAMPLE_DETAIL } as unknown as Response;
        }
        return { ok: false, status: 404, json: async () => ({}) } as unknown as Response;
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
  });

  it('当 NPC 不存在返回 404 时应展示未找到提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })),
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
