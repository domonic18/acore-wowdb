import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';

function appWithoutSpa() {
  return createApp({ publicDir: null });
}

function locationOf(response: request.Response): string {
  const location = response.headers.location;
  expect(location).toBeDefined();
  return location ?? '';
}

function queryOf(location: string): URLSearchParams {
  return new URL(location, 'http://localhost').searchParams;
}

describe('AoWoW 兼容重定向', () => {
  it.each([
    { param: 'item', id: '49623', prefix: '/item' },
    { param: 'npc', id: '2784', prefix: '/npc' },
    { param: 'object', id: '1731', prefix: '/object' },
    { param: 'zone', id: '1519', prefix: '/zone' },
    { param: 'quest', id: '2744', prefix: '/quest' },
    { param: 'spell', id: '116', prefix: '/spell' },
    { param: 'itemset', id: '831', prefix: '/item-set' },
    { param: 'achievement', id: '456', prefix: '/achievement' },
    { param: 'faction', id: '72', prefix: '/faction' },
    { param: 'skill', id: '186', prefix: '/skill' },
    { param: 'event', id: '1', prefix: '/event' },
    { param: 'title', id: '1', prefix: '/title' },
    { param: 'currency', id: '42', prefix: '/currency' },
    { param: 'sound', id: '133', prefix: '/sound' },
  ])('当 ?$param= 为正整数时应 301 到语义化路径', async ({ param, id, prefix }) => {
    const response = await request(appWithoutSpa()).get(`/?${param}=${id}`);

    expect(response.status).toBe(301);
    expect(locationOf(response)).toBe(`${prefix}/${id}`);
  });

  it.each(['0', '-1', '1.5', 'abc', '49623abc', '1e3'])(
    '当 ?item=%s 非正整数时应放行不跳转',
    async (raw) => {
      const response = await request(appWithoutSpa()).get('/').query({ item: raw });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: '资源不存在' } });
    },
  );

  it('当 ?item= 以数组重复传入时应放行不跳转', async () => {
    const response = await request(appWithoutSpa())
      .get('/')
      .query({ item: ['49623', '49624'] });

    expect(response.status).toBe(404);
  });

  it('当 ?item= 与 ?npc= 同时存在时应按 item 优先跳转', async () => {
    const response = await request(appWithoutSpa()).get('/').query({ item: '49623', npc: '2784' });

    expect(response.status).toBe(301);
    expect(locationOf(response)).toBe('/item/49623');
  });

  it('当 HEAD ?item= 时应同样 301', async () => {
    const response = await request(appWithoutSpa()).head('/?item=49623');

    expect(response.status).toBe(301);
    expect(locationOf(response)).toBe('/item/49623');
  });

  it.each([
    { query: { items: '2' }, location: '/items?class=2' },
    { query: { items: '13' }, location: '/items?class=13' },
    { query: { items: '' }, location: '/items' },
    { query: { items: '99' }, location: '/items' },
    { query: { items: 'abc' }, location: '/items' },
    { query: { npcs: '' }, location: '/npcs' },
    { query: { npcs: '2' }, location: '/npcs' },
    { query: { objects: '' }, location: '/objects' },
    { query: { objects: '3' }, location: '/objects' },
    { query: { zones: '' }, location: '/zones' },
    { query: { zones: 'abc' }, location: '/zones' },
    { query: { quests: '' }, location: '/quests' },
    { query: { quests: '2' }, location: '/quests' },
    { query: { spells: '' }, location: '/spells' },
    { query: { spells: '4' }, location: '/spells' },
    { query: { itemsets: '' }, location: '/item-sets' },
    { query: { itemsets: '2' }, location: '/item-sets' },
    { query: { achievements: '' }, location: '/achievements' },
    { query: { factions: '' }, location: '/factions' },
    { query: { skills: '' }, location: '/skills' },
    { query: { events: '' }, location: '/events' },
    { query: { titles: '' }, location: '/titles' },
    { query: { currencies: '' }, location: '/currencies' },
    { query: { sounds: '' }, location: '/sounds' },
    { query: { sounds: '1' }, location: '/sounds' },
  ])('当列表参数为 $query 时应 301 到 $location', async ({ query, location }) => {
    const response = await request(appWithoutSpa()).get('/').query(query);

    expect(response.status).toBe(301);
    expect(locationOf(response)).toBe(location);
  });

  it('当 ?search= 有关键词时应 302 到搜索页', async () => {
    const response = await request(appWithoutSpa()).get('/').query({ search: '  影之哀伤  ' });

    expect(response.status).toBe(302);
    expect(locationOf(response)).toBe(`/search?${new URLSearchParams({ q: '影之哀伤' })}`);
    expect(queryOf(locationOf(response)).get('q')).toBe('影之哀伤');
  });

  it('当 ?search= 超长时应截断到 50 字符', async () => {
    const response = await request(appWithoutSpa())
      .get('/')
      .query({ search: 'x'.repeat(80) });

    expect(response.status).toBe(302);
    expect(queryOf(locationOf(response)).get('q')).toHaveLength(50);
  });

  it('当 ?search= 仅空白时应放行不跳转', async () => {
    const response = await request(appWithoutSpa()).get('/').query({ search: '   ' });

    expect(response.status).toBe(404);
  });

  it('当 ?items=2 与 ?search= 同时存在时应按列表参数优先', async () => {
    const response = await request(appWithoutSpa()).get('/').query({ items: '2', search: 'x' });

    expect(response.status).toBe(301);
    expect(locationOf(response)).toBe('/items?class=2');
  });

  it('当携带 embed / locale 时应透传到重定向目标', async () => {
    const response = await request(appWithoutSpa())
      .get('/?item=49623')
      .query({ embed: '1', locale: '4', foo: 'bar' });

    expect(response.status).toBe(301);
    expect(locationOf(response)).toBe('/item/49623?embed=1&locale=4');
  });

  it('当目标已带查询串时应以 & 追加透传参数', async () => {
    const response = await request(appWithoutSpa()).get('/').query({ items: '2', embed: '1' });

    expect(locationOf(response)).toBe('/items?class=2&embed=1');
  });

  it('当参数均不匹配时应放行到 SPA 首页', async () => {
    const response = await request(appWithoutSpa()).get('/').query({ foo: '1' });

    expect(response.status).toBe(404);
  });

  it('当无任何参数访问根路径时应放行到 SPA 首页', async () => {
    const response = await request(appWithoutSpa()).get('/');

    expect(response.status).toBe(404);
  });

  it('当 POST / 时应不触发重定向', async () => {
    const response = await request(appWithoutSpa()).post('/?item=49623');

    expect(response.status).toBe(404);
    expect(response.headers.location).toBeUndefined();
  });
});
