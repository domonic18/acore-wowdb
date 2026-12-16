import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SoundDetailPage } from '../src/features/sounds/pages/SoundDetailPage';
import { SoundListPage } from '../src/features/sounds/pages/SoundListPage';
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

const SOUND_ROW = {
  id: 133,
  soundType: 12,
  name: 'A_Sound',
  directoryBase: 'Sound\\NPC',
  files: [{ slot: 1, path: 'Sound\\NPC\\A_Sound.wav', key: 'sound/npc/a_sound' }],
};

const SOUND_DETAIL = {
  ...SOUND_ROW,
  volume: 1,
  flags: 0,
  minDistance: 5,
  distanceCutoff: 30,
  npcs: [
    {
      id: 30641,
      nameZh: '辛达苟萨',
      nameEn: 'Sindragosa',
      subNameZh: '冰霜女王',
      rankType: 3,
      activity: 'greeting',
      source: 'npc_sounds',
    },
  ],
  spells: [
    {
      id: 133,
      nameZh: '火球术',
      nameEn: 'Fireball',
      rankZh: '等级 1',
      icon: '',
      schoolMask: 4,
      activity: 'cast',
    },
  ],
  items: [
    {
      id: 50730,
      nameZh: '格罗萨格',
      nameEn: 'Glorenzelg',
      icon: '',
      quality: 4,
      activity: 'impact',
    },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SoundListPage', () => {
  it('当声音存在时应渲染名称链接、类型、目录与分页摘要', async () => {
    stubRoutes({ '/sounds': { total: 1, page: 1, pageSize: 20, items: [SOUND_ROW] } });

    renderAt('/sounds', <SoundListPage />);

    expect(await screen.findByRole('heading', { name: '声音数据库' })).toBeTruthy();
    expect((await screen.findByRole('link', { name: 'A_Sound' })).getAttribute('href')).toBe(
      '/sound/133',
    );
    // 类型下拉的 <option> 与表格单元格同名，用 getAllByText 计数
    expect(screen.getAllByText('NPC 语音').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Sound\\NPC')).toBeTruthy();
    expect(screen.getByText('共 1 条声音（第 1 / 1 页）')).toBeTruthy();
  });

  it('当修改关键词 / 类型 / 排序时应写入查询串并重新请求', async () => {
    const calls = stubRoutes({
      '/sounds': { total: 1, page: 1, pageSize: 20, items: [SOUND_ROW] },
    });

    renderAt('/sounds', <SoundListPage />);
    await screen.findByRole('link', { name: 'A_Sound' });

    fireEvent.change(screen.getByLabelText('关键词 / ID'), { target: { value: 'axe' } });
    expect(screen.getByTestId('location').textContent).toBe('/sounds?q=axe');

    fireEvent.change(screen.getByLabelText('类型'), { target: { value: '17' } });
    fireEvent.change(screen.getByLabelText('排序'), { target: { value: 'name' } });

    expect(await screen.findByTestId('location')).toHaveProperty(
      'textContent',
      '/sounds?q=axe&type=17&sort=name',
    );
    expect(calls.some((call) => call.includes('q=axe') && call.includes('type=17'))).toBe(true);
    expect(calls.some((call) => call.includes('sort=name'))).toBe(true);
  });

  it('当接口返回空列表时应展示空态', async () => {
    stubRoutes({ '/sounds': EMPTY_PAGE });

    renderAt('/sounds', <SoundListPage />);

    expect(await screen.findByText('没有符合条件的声音。')).toBeTruthy();
  });

  it('当接口异常时应展示加载失败提示', async () => {
    stubRoutes({});

    renderAt('/sounds', <SoundListPage />);

    expect(await screen.findByText('声音列表加载失败，请确认筛选条件或稍后重试。')).toBeTruthy();
  });
});

describe('SoundDetailPage', () => {
  it('当声音存在时应渲染基础信息、音频文件、PlaySoundFile 代码与关联对象', async () => {
    stubRoutes({ '/sounds/133': SOUND_DETAIL });

    renderAt('/sound/133', <SoundDetailPage />, '/sound/:id');

    expect(await screen.findByRole('heading', { name: 'A_Sound' })).toBeTruthy();
    expect(screen.getAllByText('#133').length).toBeGreaterThanOrEqual(2);
    // 基础信息「类型」与关联 NPC「来源」都显示 NPC 语音
    expect(screen.getAllByText('NPC 语音').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Sound\\NPC')).toBeTruthy();
    expect(screen.getByText('文件槽位 1')).toBeTruthy();
    // 单测环境 VITE_ASSET_BASE_URL 为空串：播放器降级为路径文本
    expect(screen.getAllByText('Sound\\NPC\\A_Sound.wav').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('PlaySoundFile("Sound\\NPC\\A_Sound.wav", "master")')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '关联 NPC' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /辛达苟萨/ }).getAttribute('href')).toBe('/npc/30641');
    expect(screen.getByText('<冰霜女王>')).toBeTruthy();
    expect(screen.getByText('问候')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '关联法术' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /火球术/ }).getAttribute('href')).toBe('/spell/133');
    expect(screen.getByText('施法')).toBeTruthy();

    expect(screen.getByRole('heading', { name: '关联物品' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /格罗萨格/ }).getAttribute('href')).toBe('/item/50730');
    expect(screen.getByText('命中')).toBeTruthy();
  });

  it('当声音没有文件和关联对象时应展示空态提示', async () => {
    stubRoutes({
      '/sounds/133': { ...SOUND_DETAIL, files: [], npcs: [], spells: [], items: [] },
    });

    renderAt('/sound/133', <SoundDetailPage />, '/sound/:id');

    expect(await screen.findByText('该声音没有可用的音频文件。')).toBeTruthy();
    expect(screen.getByText('没有关联记录。')).toBeTruthy();
  });

  it('当声音不存在返回 404 时应展示未找到提示', async () => {
    stubRoutes({});

    renderAt('/sound/999', <SoundDetailPage />, '/sound/:id');

    expect(await screen.findByText('未找到声音 #999。')).toBeTruthy();
    expect(screen.getByRole('link', { name: '← 返回声音列表' }).getAttribute('href')).toBe(
      '/sounds',
    );
  });

  it('当 URL 中的声音 ID 非法时不发请求并提示无效 ID', () => {
    const calls = stubRoutes({});

    renderAt('/sound/abc', <SoundDetailPage />, '/sound/:id');

    expect(screen.getByText('声音 ID 无效。')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});
