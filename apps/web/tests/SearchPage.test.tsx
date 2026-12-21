import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SearchPage } from '../src/features/search/pages/SearchPage';
import { LocaleProvider } from '../src/lib/i18n';

const ITEM_HIT = {
  entityType: 'item',
  entityId: 49623,
  nameZh: '影之哀伤',
  nameEn: 'Shadowmourne',
  subTextZh: '双手斧',
  icon: 'inv_axe',
  quality: 6,
  itemLevel: 284,
  reqLevel: 80,
};

const NPC_HIT = {
  entityType: 'npc',
  entityId: 30641,
  nameZh: '辛达苟萨',
  nameEn: 'Sindragosa',
  subTextZh: '冰霜女王',
  icon: '',
  quality: -1,
  itemLevel: 0,
  reqLevel: 0,
};

const OBJECT_HIT = {
  entityType: 'object',
  entityId: 1731,
  nameZh: '牢狱大门',
  nameEn: 'Doodad',
  subTextZh: '',
  icon: '',
  quality: -1,
  itemLevel: 0,
  reqLevel: 0,
};

const ZONE_HIT = {
  entityType: 'zone',
  entityId: 1519,
  nameZh: '艾尔文森林',
  nameEn: 'Elwynn Forest',
  subTextZh: '',
  icon: '',
  quality: -1,
  itemLevel: 0,
  reqLevel: 0,
};

const SPELL_HIT = {
  entityType: 'spell',
  entityId: 133,
  nameZh: '火球术',
  nameEn: 'Fireball',
  subTextZh: '火焰',
  icon: 'spell_fire_flamebolt',
  quality: -1,
  itemLevel: 0,
  reqLevel: 1,
};

const MOUNT_HIT = {
  entityType: 'mount',
  entityId: 17481,
  nameZh: '无敌',
  nameEn: 'Invincible',
  subTextZh: '飞行',
  icon: 'ability_mount_undeadhorse',
  quality: -1,
  itemLevel: 0,
  reqLevel: 0,
};

function renderPage(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <LocaleProvider>
          <SearchPage />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** 按 URL 分流：overview 返回分组、search 返回分页列表，便于同时覆盖两种请求 */
function stubFetch(overview: unknown, search: unknown, ok = true): string[] {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL) => {
      const href = String(url);
      urls.push(href);
      return {
        ok,
        json: async () => (href.includes('/search/overview') ? overview : search),
      } as unknown as Response;
    }),
  );
  return urls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SearchPage', () => {
  it('当未指定类型时应按总览分组渲染并按命中数提供「更多结果」入口', async () => {
    const urls = stubFetch(
      {
        groups: [
          { entityType: 'item', total: 12, items: [ITEM_HIT] },
          { entityType: 'npc', total: 1, items: [NPC_HIT] },
          { entityType: 'object', total: 1, items: [OBJECT_HIT] },
          { entityType: 'zone', total: 1, items: [ZONE_HIT] },
        ],
      },
      { total: 0, page: 1, pageSize: 20, items: [] },
    );

    renderPage('/search?q=影之哀伤');

    expect(await screen.findByText('影之哀伤')).toBeTruthy();
    expect(screen.getByText('284')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /NPC/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /辛达苟萨/ }).getAttribute('href')).toBe('/npc/30641');
    // 已上线的物体 / 区域命中直达详情页
    expect(screen.getByRole('link', { name: /牢狱大门/ }).getAttribute('href')).toBe(
      '/object/1731',
    );
    expect(screen.getByRole('link', { name: /艾尔文森林/ }).getAttribute('href')).toBe(
      '/zone/1519',
    );
    expect(screen.getByRole('tab', { name: /物体 1/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /区域 1/ })).toBeTruthy();

    const more = screen.getByRole('link', { name: /更多结果/ });
    expect(more.getAttribute('href')).toBe(
      `/search?${new URLSearchParams({ q: '影之哀伤', type: 'item' })}`,
    );
    expect(screen.getAllByRole('link', { name: /更多结果/ })).toHaveLength(1);

    expect(urls[0]).toContain('/api/v1/search/overview?q=');
    expect(urls.some((href) => href.includes('/api/v1/search?'))).toBe(false);
    expect(screen.getByRole('tab', { name: '全部' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /NPC 1/ })).toBeTruthy();
  });

  it('当指定类型时应请求该类型的分页列表并高亮对应 tab', async () => {
    const urls = stubFetch(
      { groups: [{ entityType: 'npc', total: 1, items: [NPC_HIT] }] },
      { total: 1, page: 1, pageSize: 20, items: [NPC_HIT] },
    );

    renderPage('/search?q=辛达苟萨&type=npc');

    const link = await screen.findByRole('link', { name: /辛达苟萨/ });
    expect(link.getAttribute('href')).toBe('/npc/30641');
    expect(screen.getByText('冰霜女王')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /NPC 1/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: '全部' }).getAttribute('aria-selected')).toBe('false');
    expect(screen.queryByRole('link', { name: /更多结果/ })).toBeNull();
    expect(urls.some((href) => href.includes('/api/v1/search?') && href.includes('type=npc'))).toBe(
      true,
    );
  });

  it('当点击 tab 时应切换 URL 的 type 参数', async () => {
    stubFetch(
      { groups: [{ entityType: 'item', total: 1, items: [ITEM_HIT] }] },
      {
        total: 1,
        page: 1,
        pageSize: 20,
        items: [ITEM_HIT],
      },
    );

    renderPage('/search?q=影之哀伤&type=item');
    await screen.findByRole('tab', { name: /物品 1/ });

    fireEvent.click(screen.getByRole('tab', { name: '全部' }));

    expect(await screen.findByRole('heading', { name: /物品/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: '全部' }).getAttribute('aria-selected')).toBe('true');
  });

  it('当命中的是法术与坐骑时应渲染法术 tab 并直达法术详情页', async () => {
    stubFetch(
      {
        groups: [
          { entityType: 'spell', total: 1, items: [SPELL_HIT] },
          { entityType: 'mount', total: 1, items: [MOUNT_HIT] },
        ],
      },
      { total: 0, page: 1, pageSize: 20, items: [] },
    );

    renderPage('/search?q=火球术');

    expect(await screen.findByRole('link', { name: /火球术/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /火球术/ }).getAttribute('href')).toBe('/spell/133');
    expect(screen.getByRole('link', { name: /无敌/ }).getAttribute('href')).toBe('/spell/17481');
    expect(screen.getByRole('tab', { name: /法术 1/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /坐骑 1/ })).toBeTruthy();
  });

  it('当命中的是字典实体时应直达成就 / 套装 / 事件详情页', async () => {
    const dictHit = (entityType: string, entityId: number, nameZh: string, icon = '') => ({
      entityType,
      entityId,
      nameZh,
      nameEn: '',
      subTextZh: '',
      icon,
      quality: -1,
      itemLevel: 0,
      reqLevel: 0,
    });
    stubFetch(
      {
        groups: [
          {
            entityType: 'achievement',
            total: 1,
            items: [dictHit('achievement', 1288, '天灾克星', 'achievement_boss_kelthuzad_01')],
          },
          { entityType: 'item_set', total: 1, items: [dictHit('item_set', 831, '圣光使徒战甲')] },
          { entityType: 'event', total: 1, items: [dictHit('event', 1, '春节')] },
        ],
      },
      { total: 0, page: 1, pageSize: 20, items: [] },
    );

    renderPage('/search?q=春节');

    expect((await screen.findByRole('link', { name: /天灾克星/ })).getAttribute('href')).toBe(
      '/achievement/1288',
    );
    expect(screen.getByRole('link', { name: /圣光使徒战甲/ }).getAttribute('href')).toBe(
      '/item-set/831',
    );
    expect(screen.getByRole('link', { name: /春节/ }).getAttribute('href')).toBe('/event/1');
    expect(screen.getByRole('tab', { name: /成就 1/ })).toBeTruthy();
  });

  it('接口失败时给出明确错误提示，而不是空白页', async () => {
    stubFetch({}, {}, false);

    renderPage('/search?q=foo');

    expect(await screen.findByText(/搜索请求失败/)).toBeTruthy();
  });

  it('当总览无命中时应显示空态', async () => {
    stubFetch({ groups: [] }, { total: 0, page: 1, pageSize: 20, items: [] });

    renderPage('/search?q=不存在');

    expect(await screen.findByText('未找到匹配结果。')).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('无关键词时不发起请求', () => {
    const urls = stubFetch({ groups: [] }, { total: 0, page: 1, pageSize: 20, items: [] });

    renderPage('/search');

    expect(screen.getByText('请输入关键词开始搜索。')).toBeTruthy();
    expect(urls).toEqual([]);
  });

  it('当搜索落定且无命中时应经防抖上报搜索词 beacon（empty=true）', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL, init?: RequestInit) => {
        const href = String(url);
        calls.push({ url: href, init });
        const body = href.includes('/api/v1/beacon')
          ? {}
          : href.includes('/search/overview')
            ? { groups: [] }
            : { total: 0, page: 1, pageSize: 20, items: [] };
        return { ok: true, json: async () => body } as unknown as Response;
      }),
    );

    renderPage('/search?q=不存在');

    expect(await screen.findByText('未找到匹配结果。')).toBeTruthy();
    await waitFor(
      () => {
        expect(calls.some((call) => call.url.includes('/api/v1/beacon'))).toBe(true);
      },
      { timeout: 2500 },
    );
    const beacon = calls.find((call) => call.url.includes('/api/v1/beacon'));
    expect(beacon?.init).toMatchObject({ method: 'POST', keepalive: true });
    expect(JSON.parse(String(beacon?.init?.body))).toEqual({
      type: 'search',
      q: '不存在',
      empty: true,
    });
  });
});
