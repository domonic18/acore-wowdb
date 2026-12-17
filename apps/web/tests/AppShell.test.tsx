import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppShell } from '../src/app/AppShell';
import { LocaleProvider } from '../src/lib/i18n';

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

function renderShell(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <AppShell>
            <Routes>
              <Route path="/" element={<p>首页内容</p>} />
              <Route path="/search" element={<LocationProbe />} />
              <Route path="/items" element={<LocationProbe />} />
              <Route path="/npcs" element={<LocationProbe />} />
              <Route path="/zones" element={<LocationProbe />} />
              <Route path="/objects" element={<LocationProbe />} />
              <Route path="/quests" element={<LocationProbe />} />
              <Route path="/spells" element={<LocationProbe />} />
              <Route path="/mounts" element={<LocationProbe />} />
              <Route path="/currencies" element={<LocationProbe />} />
            </Routes>
          </AppShell>
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function stubFetch(response: unknown, ok = true) {
  const fetchMock = vi.fn(async () => ({ ok, json: async () => response }) as unknown as Response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const SITE_META = {
  version: '0.1.0.123',
  buildSha: 'abc1234',
  buildTime: '2026-12-15T12:30:00Z',
  dataUpdatedAt: '2026-12-15T12:31:40Z',
  dataVersion: '20261215T120000Z-1ebfc0e',
  stats: {
    items: 46321,
    npcs: 30171,
    zones: 2307,
    objects: 21583,
    quests: 9470,
    spells: 50067,
    mounts: 514,
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AppShell', () => {
  it('当 ?embed=1 时应隐藏导航与页脚且不请求站点元信息', () => {
    const fetchMock = stubFetch(SITE_META);

    renderShell('/?embed=1');

    expect(screen.getByText('首页内容')).toBeTruthy();
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('contentinfo')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('当点击导航子菜单按钮时应展开下拉并经子项跳转到分类列表', async () => {
    stubFetch(SITE_META);

    renderShell('/');

    const trigger = screen.getByRole('button', { name: '物品子菜单' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const weapon = screen.getByRole('menuitem', { name: '武器' });
    expect(weapon.getAttribute('href')).toBe('/items?class=2');
    fireEvent.click(weapon);

    expect(await screen.findByTestId('location')).toHaveProperty('textContent', '/items?class=2');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('当点击地区 / 道具子菜单时应按类型跳转到对应列表', async () => {
    stubFetch(SITE_META);

    renderShell('/');

    fireEvent.click(screen.getByRole('button', { name: '道具子菜单' }));
    const chest = screen.getByRole('menuitem', { name: '箱子' });
    expect(chest.getAttribute('href')).toBe('/objects?type=3');
    fireEvent.click(chest);

    expect(await screen.findByTestId('location')).toHaveProperty('textContent', '/objects?type=3');

    fireEvent.click(screen.getByRole('button', { name: '地区子菜单' }));
    const raid = screen.getByRole('menuitem', { name: '团队副本' });
    expect(raid.getAttribute('href')).toBe('/zones?type=raid');
  });

  it('当点击任务子菜单时应按阵营 / 等级段跳转到任务列表', () => {
    stubFetch(SITE_META);

    renderShell('/');

    fireEvent.click(screen.getByRole('button', { name: '任务子菜单' }));
    expect(screen.getByRole('menuitem', { name: '联盟任务' }).getAttribute('href')).toBe(
      '/quests?side=1',
    );
    fireEvent.click(screen.getByRole('menuitem', { name: '61 - 70 级' }));

    expect(screen.getByTestId('location')).toHaveProperty(
      'textContent',
      '/quests?minQuestLevel=61&maxQuestLevel=70',
    );
  });

  it('当点击法术子菜单时应按分类跳转到法术列表且坐骑是一级链接', async () => {
    stubFetch(SITE_META);

    renderShell('/');

    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('link', { name: '法术' }).getAttribute('href')).toBe('/spells');
    expect(within(banner).getByRole('link', { name: '坐骑' }).getAttribute('href')).toBe('/mounts');

    fireEvent.click(screen.getByRole('button', { name: '法术子菜单' }));
    expect(screen.getByRole('menuitem', { name: '其他' }).getAttribute('href')).toBe(
      '/spells?category=0',
    );
    expect(screen.getByRole('menuitem', { name: '坐骑' }).getAttribute('href')).toBe(
      '/spells?category=8',
    );
    fireEvent.click(screen.getByRole('menuitem', { name: '其他' }));

    expect(await screen.findByTestId('location')).toHaveProperty(
      'textContent',
      '/spells?category=0',
    );
  });

  it('当点击「更多」按钮时应展开事件 / 头衔 / 货币 / 声音入口且没有「全部」项', async () => {
    stubFetch(SITE_META);

    renderShell('/');

    expect(
      within(screen.getByRole('banner')).getByRole('link', { name: '套装' }).getAttribute('href'),
    ).toBe('/item-sets');
    // 「更多」没有一级页面：标签本身是展开按钮，不是链接
    expect(screen.queryByRole('link', { name: '更多' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '更多子菜单' }));
    expect(screen.queryByRole('menuitem', { name: '全部更多' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: '事件' }).getAttribute('href')).toBe('/events');
    expect(screen.getByRole('menuitem', { name: '头衔' }).getAttribute('href')).toBe('/titles');
    expect(screen.getByRole('menuitem', { name: '货币' }).getAttribute('href')).toBe('/currencies');
    expect(screen.getByRole('menuitem', { name: '声音' }).getAttribute('href')).toBe('/sounds');
    fireEvent.click(screen.getByRole('menuitem', { name: '货币' }));

    expect(await screen.findByTestId('location')).toHaveProperty('textContent', '/currencies');
  });

  it('当按 Esc 时应收起已展开的子菜单', () => {
    stubFetch(SITE_META);

    renderShell('/');

    const trigger = screen.getByRole('button', { name: 'NPC子菜单' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menuitem', { name: '精英' }).getAttribute('href')).toBe(
      '/npcs?rank=1',
    );

    fireEvent.keyDown(trigger, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('当提交顶栏搜索时应跳转到 /search?q=…', async () => {
    stubFetch(SITE_META);

    renderShell('/');

    expect(screen.getByRole('link', { name: /老克塔数据库/ }).getAttribute('href')).toBe('/');
    const input = screen.getByRole('searchbox', { name: '全站搜索' });
    fireEvent.change(input, { target: { value: '  辛达苟萨  ' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);

    expect(await screen.findByTestId('location')).toHaveProperty(
      'textContent',
      `/search?${new URLSearchParams({ q: '辛达苟萨' })}`,
    );
  });

  it('当站点元信息接口成功时应在页脚展示版本、构建号与数据更新时间', async () => {
    stubFetch(SITE_META);

    renderShell('/');

    expect(await screen.findByText(/build abc1234/)).toBeTruthy();
    expect(screen.getByText(/数据更新于 \d{4}-\d{2}-\d{2} \d{2}:\d{2}/)).toBeTruthy();
    expect(screen.getByText(/© 2026 lokta\.cn/)).toBeTruthy();
    expect(screen.getByText(/与 Blizzard Entertainment 无关/)).toBeTruthy();
  });

  it('当站点元信息接口失败时应静默降级为仅显示前端版本号', async () => {
    stubFetch({}, false);

    renderShell('/');

    expect(await screen.findByText(/^v/)).toBeTruthy();
    expect(screen.queryByText(/build/)).toBeNull();
    expect(screen.getByText(/© 2026 lokta\.cn/)).toBeTruthy();
  });

  it('当经语言菜单切到 English 时导航与子菜单应改为英文且链接不变', async () => {
    stubFetch(SITE_META);

    renderShell('/');

    fireEvent.click(screen.getByRole('button', { name: '语言' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'English' }));

    const banner = screen.getByRole('banner');
    expect(within(banner).queryByRole('link', { name: '物品' })).toBeNull();
    expect(within(banner).getByRole('link', { name: 'Items' }).getAttribute('href')).toBe('/items');
    expect(within(banner).getByRole('link', { name: 'NPCs' }).getAttribute('href')).toBe('/npcs');
    expect(within(banner).getByRole('link', { name: 'Zones' }).getAttribute('href')).toBe('/zones');
    expect(within(banner).getByRole('link', { name: 'Objects' }).getAttribute('href')).toBe(
      '/objects',
    );
    expect(within(banner).getByRole('link', { name: 'Spells' }).getAttribute('href')).toBe(
      '/spells',
    );
    expect(within(banner).getByRole('link', { name: 'Mounts' }).getAttribute('href')).toBe(
      '/mounts',
    );
    expect(screen.queryByRole('searchbox', { name: 'Site search' })).toBeTruthy();

    const trigger = screen.getByRole('button', { name: 'Items submenu' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menuitem', { name: 'Weapon' }).getAttribute('href')).toBe(
      '/items?class=2',
    );
    fireEvent.keyDown(trigger, { key: 'Escape' });

    fireEvent.click(screen.getByRole('button', { name: 'Objects submenu' }));
    expect(screen.getByRole('menuitem', { name: 'Chest' }).getAttribute('href')).toBe(
      '/objects?type=3',
    );

    expect(await screen.findByText(/Data updated \d{4}-\d{2}-\d{2} \d{2}:\d{2}/)).toBeTruthy();
  });
});
