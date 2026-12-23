import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ObjectDetailPage } from '../src/features/objects/pages/ObjectDetailPage';
import { LocaleProvider } from '../src/lib/i18n';

function renderDetail(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LocaleProvider>
          <Routes>
            <Route path="/object/:id" element={<ObjectDetailPage />} />
          </Routes>
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const SAMPLE_OBJECT = {
  id: 179484,
  nameZh: '上锁的宝箱',
  nameEn: 'Locked Chest',
  objectType: 3,
  displayId: 1000,
  reqSkillId: 242,
  reqSkillValue: 330,
  zoneId: 1377,
  zoneNameZh: '冬泉谷',
  cuFlags: 0,
  detail: {
    faction: 0,
    flags: 4,
    minGold: 5000,
    maxGold: 20000,
    size: 1,
    data: [179484, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    iconName: 'Loot',
    castBarCaptionZh: '',
    lockId: 25,
    lootId: 179484,
    reqSkillNameZh: '开锁',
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

describe('ObjectDetailPage', () => {
  it('当物体存在时应渲染基础信息、浮窗预览、刷新点与掉落', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.includes('/api/v1/objects/179484/spawns')) {
          return jsonResponse({
            total: 1,
            page: 1,
            pageSize: 20,
            items: [
              {
                id: 7,
                guid: 50001,
                mapId: 1,
                zoneId: 1377,
                zoneNameZh: '冬泉谷',
                floor: 0,
                areaX: 30,
                areaY: 70,
                worldX: 6123.4,
                worldY: -4321.1,
                worldZ: 820.75,
                respawnSec: 900,
                spawnMask: 1,
                phaseMask: 1,
              },
            ],
          });
        }
        if (href.includes('/api/v1/objects/179484/loot')) {
          return jsonResponse({
            total: 1,
            page: 1,
            pageSize: 20,
            items: [
              {
                itemId: 4306,
                nameZh: '狮心盾',
                nameEn: '',
                icon: 'inv_shield_06',
                quality: 3,
                itemLevel: 60,
                dropChance: 100,
                minCount: 1,
                maxCount: 1,
                lootMode: 1,
                isQuestRequired: false,
                referenceChain: null,
                conditionDesc: null,
              },
            ],
          });
        }
        if (href.includes('/api/v1/tooltip/object/179484')) {
          return jsonResponse({
            key: 'object:179484',
            entityType: 'object',
            id: 179484,
            nameZh: '上锁的宝箱',
            nameEn: 'Locked Chest',
            quality: -1,
            icon: '',
            lines: [{ text: '需要开锁 (330)', color: '#ff2020' }],
          });
        }
        if (href.endsWith('/api/v1/objects/179484')) {
          return jsonResponse(SAMPLE_OBJECT);
        }
        return notFound();
      }),
    );

    renderDetail('/object/179484');

    expect(await screen.findByRole('heading', { level: 1, name: '上锁的宝箱' })).toBeTruthy();
    expect(screen.getByText('Locked Chest')).toBeTruthy();
    expect(document.title).toBe('上锁的宝箱 - 物体 - WLK 数据库 · WotLK DB');

    // 面包屑与「物体 ID」事实行都渲染 #179484；类型出现在标题副行与类型事实行
    expect(screen.getAllByText('#179484')).toHaveLength(2);
    expect(screen.getAllByText('箱子')).toHaveLength(2);
    expect(screen.getByText('开锁 (330)')).toBeTruthy();
    expect(screen.getByText('#25')).toBeTruthy();
    expect(screen.getByText('50银 - 2金')).toBeTruthy();
    expect(screen.getByText('#1000')).toBeTruthy();

    // 所在区域事实行与刷新点表格都把区域渲染为站内链接
    expect(screen.getAllByText('冬泉谷')).toHaveLength(2);
    for (const link of screen.getAllByRole('link', { name: '冬泉谷' })) {
      expect(link.getAttribute('href')).toBe('/zone/1377');
    }

    expect(await screen.findByText('需要开锁 (330)')).toBeTruthy();

    expect(screen.getByText('共 1 个刷新点')).toBeTruthy();
    expect(
      screen.getByText('地图资产未配置（VITE_ASSET_BASE_URL），地图文件：maps/1377.png'),
    ).toBeTruthy();
    expect(screen.queryByText(/6123\.4/)).toBeNull();
    expect(screen.getByText('15分')).toBeTruthy();

    expect(screen.getByText('共 1 条掉落记录')).toBeTruthy();
    const lootRow = screen.getByRole('row', { name: /狮心盾/ });
    expect(
      within(lootRow)
        .getByRole('link', { name: /狮心盾/ })
        .getAttribute('href'),
    ).toBe('/item/4306');
    expect(within(lootRow).getByText('100%')).toBeTruthy();
    expect(within(lootRow).getByText('1')).toBeTruthy();

    expect(screen.getByRole('link', { name: 'Wowhead' }).getAttribute('href')).toBe(
      'https://www.wowhead.com/wotlk/object=179484',
    );
    expect(screen.getByRole('button', { name: '链接' })).toBeTruthy();
  });

  it('当物体没有刷新点与掉落时应展示空态文案', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        const href = String(url);
        if (href.endsWith('/api/v1/objects/179484')) {
          return jsonResponse({
            ...SAMPLE_OBJECT,
            zoneId: null,
            zoneNameZh: '',
            detail: { ...SAMPLE_OBJECT.detail, minGold: 0, maxGold: 0 },
          });
        }
        if (href.includes('/spawns') || href.includes('/loot')) {
          return jsonResponse({ total: 0, page: 1, pageSize: 20, items: [] });
        }
        return notFound();
      }),
    );

    renderDetail('/object/179484');

    expect(await screen.findByText('暂无刷新点记录。')).toBeTruthy();
    expect(screen.getByText('暂无掉落记录。')).toBeTruthy();
  });

  it('当物体不存在返回 404 时应展示未找到提示', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => notFound()),
    );

    renderDetail('/object/9999999');

    expect(await screen.findByText('未找到物体 #9999999。')).toBeTruthy();
  });

  it('当 URL 中的物体 ID 非法时不发请求并提示无效 ID', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    renderDetail('/object/not-a-number');

    expect(screen.getByText('无效的物体 ID。')).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
