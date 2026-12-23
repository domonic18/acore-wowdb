import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ZoneDetailPage } from '../src/features/zones/pages/ZoneDetailPage';
import { LocaleProvider } from '../src/lib/i18n';

function renderDetail(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LocaleProvider>
          <Routes>
            <Route path="/zone/:id" element={<ZoneDetailPage />} />
          </Routes>
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_ZONE = {
  id: 4812,
  nameZh: '冰冠堡垒',
  nameEn: 'Icecrown Citadel',
  parentId: 4395,
  parentNameZh: '达拉然',
  parentNameEn: 'Dalaran',
  mapId: 631,
  mapNameZh: '冰冠堡垒',
  zoneType: 'raid',
  continentId: null,
  minLevel: 80,
  maxLevel: 83,
  floorCount: 8,
  expansion: 2,
  childCount: 2,
  detail: {
    areaBit: 1,
    explorationLevel: -1,
    areaLevel: 80,
    factionGroupMask: 2,
    flags: 0,
    ambienceId: 0,
    zoneMusic: 0,
    introSound: 0,
    minElevation: 0,
    mapNameZh: 'IcecrownCitadel',
    mapDirectory: 'IcecrownCitadel',
    entranceMap: 4395,
    entranceX: 5570.5,
    entranceY: 2150.25,
    maxPlayers: 25,
    hasMapTexture: true,
  },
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

describe('ZoneDetailPage', () => {
  it('当区域存在时应渲染基础信息、子区域、区域生物与区域物体', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.includes('/api/v1/zones?')) {
          return jsonResponse({
            total: 2,
            page: 1,
            pageSize: 50,
            items: [
              {
                id: 4813,
                nameZh: '堡垒下层',
                nameEn: 'The Lower Citadel',
                parentId: 4812,
                mapId: 631,
                zoneType: 'raid',
                continentId: null,
                minLevel: 80,
                maxLevel: 82,
                floorCount: 0,
                expansion: 2,
              },
              {
                id: 4814,
                nameZh: '冰龙走廊',
                nameEn: 'Frostwing Halls',
                parentId: 4812,
                mapId: 631,
                zoneType: 'raid',
                continentId: null,
                minLevel: 81,
                maxLevel: 83,
                floorCount: 0,
                expansion: 2,
              },
            ],
          });
        }
        if (href.includes('/api/v1/zones/4812/creatures')) {
          return jsonResponse({
            total: 1,
            page: 1,
            pageSize: 20,
            items: [
              {
                id: 36597,
                nameZh: '玛洛嘉领主',
                nameEn: 'Lord Marrowgar',
                subNameZh: '',
                minLevel: 83,
                maxLevel: 83,
                rankType: 3,
                isBoss: true,
                spawnCount: 2,
              },
            ],
          });
        }
        if (href.includes('/api/v1/zones/4812/objects')) {
          return jsonResponse({
            total: 1,
            page: 1,
            pageSize: 20,
            items: [
              {
                id: 202202,
                nameZh: '冰冠堡垒宝库',
                nameEn: 'Icecrown Citadel Vault',
                objectType: 3,
                spawnCount: 1,
              },
            ],
          });
        }
        if (href.endsWith('/api/v1/zones/4812')) {
          return jsonResponse(SAMPLE_ZONE);
        }
        return notFound();
      }),
    );

    renderDetail('/zone/4812');

    expect(await screen.findByRole('heading', { level: 1, name: '冰冠堡垒' })).toBeTruthy();
    expect(screen.getByText('Icecrown Citadel')).toBeTruthy();
    expect(document.title).toBe('冰冠堡垒 - 区域 - WLK 数据库 · WotLK DB');

    // 面包屑与「区域 ID」事实行都渲染 #4812
    expect(screen.getAllByText('#4812')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /达拉然/ }).getAttribute('href')).toBe('/zone/4395');
    expect(screen.getByText('80 - 83')).toBeTruthy();
    expect(screen.getByText('80')).toBeTruthy();
    expect(screen.getByText('联盟')).toBeTruthy();
    expect(screen.queryByText('该区域暂未开放')).toBeNull();
    expect(screen.getByText('#4395')).toBeTruthy();
    expect(screen.getByText('25')).toBeTruthy();
    expect(screen.getByText('8')).toBeTruthy();
    expect(screen.getByText('巫妖王之怒')).toBeTruthy();
    // 地图区块：多层实例首层文件名带楼层后缀；资产域未配置时降级为地图路径文本
    expect(screen.getByRole('heading', { name: '地图' })).toBeTruthy();
    expect(
      screen.getByText('地图资产未配置（VITE_ASSET_BASE_URL），地图文件：maps/4812-1.png'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: '第 1 层' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.queryByText(/5570\.5/)).toBeNull();
    // 类型事实行与头部「类型 / 所在地图」副行各出现一次（副行各项带图标，无文字分隔符）
    expect(screen.getAllByText('团队副本')).toHaveLength(2);
    const questsLink = screen.getByRole('link', { name: '本区域任务' });
    expect(questsLink.getAttribute('href')).toBe('/quests?zoneId=4812');
    expect(questsLink.parentElement?.textContent).toBe('团队副本冰冠堡垒本区域任务');

    // 子区域
    expect(screen.getByText('共 2 个子区域')).toBeTruthy();
    expect(screen.getByRole('link', { name: /堡垒下层/ }).getAttribute('href')).toBe('/zone/4813');
    expect(screen.getByRole('link', { name: /冰龙走廊/ }).getAttribute('href')).toBe('/zone/4814');
    expect(screen.getByText('80 - 82')).toBeTruthy();
    expect(screen.getByText('81 - 83')).toBeTruthy();

    // 区域生物：精英类型列 + 首领徽章 + 刷新点数
    expect(await screen.findByText('共 1 种生物')).toBeTruthy();
    const creatureRow = screen.getByRole('row', { name: /玛洛嘉领主/ });
    expect(
      within(creatureRow)
        .getByRole('link', { name: /玛洛嘉领主/ })
        .getAttribute('href'),
    ).toBe('/npc/36597');
    expect(within(creatureRow).getByText('83')).toBeTruthy();
    // 精英类型列（rankType 3 = 世界首领）+ 首领徽章
    expect(within(creatureRow).getByText('世界首领')).toBeTruthy();
    expect(within(creatureRow).getByText('首领')).toBeTruthy();
    expect(within(creatureRow).getByText('2')).toBeTruthy();

    // 区域物体
    expect(await screen.findByText('共 1 种物体')).toBeTruthy();
    const objectRow = screen.getByRole('row', { name: /冰冠堡垒宝库/ });
    expect(
      within(objectRow)
        .getByRole('link', { name: /冰冠堡垒宝库/ })
        .getAttribute('href'),
    ).toBe('/object/202202');
    expect(within(objectRow).getByText('箱子')).toBeTruthy();

    // 区域没有游戏内浮窗，也不渲染浮窗预览
    expect(screen.queryByText('游戏内浮窗预览')).toBeNull();

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/zone=4812',
    );
    expect(screen.getByRole('button', { name: '链接' })).toBeTruthy();
  });

  it('当区域被运营禁用时应渲染未开放横幅并说明来源、难度与备注', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/zones/4812')) {
          return jsonResponse({
            ...SAMPLE_ZONE,
            disabled: true,
            detail: {
              ...SAMPLE_ZONE.detail,
              disabled: {
                sources: ['disables', 'keepout'],
                modes: [1, 2],
                comment: 'Icecrown Citadel / (25人副本)冰冠堡垒',
              },
            },
          });
        }
        return notFound();
      }),
    );

    renderDetail('/zone/4812');

    const banner = await screen.findByRole('note');
    expect(within(banner).getByText('该区域暂未开放')).toBeTruthy();
    expect(within(banner).getByText('核心禁用表 + 区域封禁')).toBeTruthy();
    expect(within(banner).getByText('生效难度：10 人普通 / 25 人普通')).toBeTruthy();
    expect(within(banner).getByText('备注：Icecrown Citadel / (25人副本)冰冠堡垒')).toBeTruthy();
  });

  it('当区域禁用命中全部难度时应显示全部难度而不是逐项列出', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        if (String(url).endsWith('/api/v1/zones/4812')) {
          return jsonResponse({
            ...SAMPLE_ZONE,
            disabled: true,
            detail: {
              ...SAMPLE_ZONE.detail,
              disabled: { sources: ['disables'], modes: [1, 2, 3, 4], comment: '' },
            },
          });
        }
        return notFound();
      }),
    );

    renderDetail('/zone/4812');

    const banner = await screen.findByRole('note');
    expect(within(banner).getByText('核心禁用表')).toBeTruthy();
    expect(within(banner).getByText('生效难度：全部难度')).toBeTruthy();
    expect(within(banner).queryByText(/备注：/)).toBeNull();
  });

  it('当区域不存在返回 404 时应展示未找到提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => notFound()),
    );

    renderDetail('/zone/9999999');

    expect(await screen.findByText('未找到区域 #9999999。')).toBeTruthy();
  });

  it('当区域详情接口异常时应展示加载失败提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );

    renderDetail('/zone/4812');

    expect(await screen.findByText('加载区域详情失败，请稍后重试。')).toBeTruthy();
  });

  it('当 URL 中的区域 ID 非法时不发请求并提示无效 ID', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    renderDetail('/zone/not-a-number');

    expect(screen.getByText('无效的区域 ID。')).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
