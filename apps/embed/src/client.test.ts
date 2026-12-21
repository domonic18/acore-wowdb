import { describe, expect, it, vi } from 'vitest';

import { createClient } from './client.js';

const BASE = 'https://db.example.com';

const PAYLOAD = {
  key: 'item:49623',
  entityType: 'item',
  id: 49623,
  nameZh: '影之哀伤',
  nameEn: 'Shadowmourne',
  quality: 6,
  icon: 'inv_axe',
  lines: [{ text: '双手斧' }, { text: '  +10 力量', color: '#1eff00', indent: 1 }],
};

function stubFetch(data: unknown): { fetchImpl: typeof fetch; calls: () => number } {
  const fn = vi.fn(async () => ({ ok: true, json: async () => data }) as unknown as Response);
  return { fetchImpl: fn as unknown as typeof fetch, calls: () => fn.mock.calls.length };
}

describe('createClient.get', () => {
  it('当载荷符合契约时应原样返回并命中页面缓存', async () => {
    const { fetchImpl, calls } = stubFetch(PAYLOAD);
    const client = createClient(BASE, fetchImpl);

    expect(await client.get('item', 49623, '')).toEqual(PAYLOAD);
    expect(await client.get('item', 49623, '')).toEqual(PAYLOAD);
    expect(calls()).toBe(1);
  });

  it.each([
    ['null', null],
    ['数组', [PAYLOAD]],
    ['字符串', 'ok'],
    ['通用列表响应', { success: true, count: 0, data: [] }],
    ['缺少 nameZh', { ...PAYLOAD, nameZh: undefined }],
    ['nameZh 非字符串', { ...PAYLOAD, nameZh: 1 }],
    ['quality 非数字', { ...PAYLOAD, quality: '6' }],
    ['lines 不是数组', { ...PAYLOAD, lines: '双手斧' }],
    ['lines 含 null', { ...PAYLOAD, lines: [null] }],
    ['lines 元素缺少 text', { ...PAYLOAD, lines: [{ color: '#fff' }] }],
    ['lines 元素 text 非字符串', { ...PAYLOAD, lines: [{ text: 1 }] }],
  ])('当响应为「%s」时应返回 null 且不写缓存', async (_label, data) => {
    const { fetchImpl, calls } = stubFetch(data);
    const client = createClient(BASE, fetchImpl);

    expect(await client.get('item', 49623, '')).toBeNull();
    expect(await client.get('item', 49623, '')).toBeNull();
    expect(calls()).toBe(2);
  });

  it('当接口 4xx / 5xx 时应返回 null', async () => {
    const fetchImpl = vi.fn(
      async () => ({ ok: false }) as unknown as Response,
    ) as unknown as typeof fetch;
    const client = createClient(BASE, fetchImpl);
    expect(await client.get('item', 49623, '')).toBeNull();
  });

  it('当请求抛错时应返回 null', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    const client = createClient(BASE, fetchImpl);
    expect(await client.get('item', 49623, '')).toBeNull();
  });
});

describe('createClient.summarize', () => {
  it('当批量响应合法时应原样返回', async () => {
    const summaries = [
      { key: 'item:49623', nameZh: '影之哀伤', quality: 6, icon: 'inv_axe' },
      { key: 'item:19019', nameZh: '雷霆之怒', quality: 5, icon: '' },
    ];
    const { fetchImpl } = stubFetch(summaries);
    const client = createClient(BASE, fetchImpl);
    expect(await client.summarize(['item:49623', 'item:19019'])).toEqual(summaries);
  });

  it.each([
    ['null', null],
    ['单条摘要对象', { key: 'item:49623', nameZh: '影之哀伤', quality: 6 }],
    ['字符串', 'ok'],
  ])('当批量响应为「%s」时应返回空数组', async (_label, data) => {
    const { fetchImpl } = stubFetch(data);
    const client = createClient(BASE, fetchImpl);
    expect(await client.summarize(['item:49623'])).toEqual([]);
  });

  it('当批量响应混入不合契约的元素时应过滤掉', async () => {
    const valid = { key: 'item:49623', nameZh: '影之哀伤', quality: 6, icon: '' };
    const { fetchImpl } = stubFetch([
      valid,
      null,
      { key: 'item:1' },
      { nameZh: '无名', quality: 6 },
    ]);
    const client = createClient(BASE, fetchImpl);
    expect(await client.summarize(['item:49623'])).toEqual([valid]);
  });

  it('当某个分片失败时不应影响其他分片', async () => {
    // 51 个键按 50 条上限切成两片，让第一片抛错、第二片正常返回
    const keys = Array.from({ length: 51 }, (_, i) => `item:${i + 1}`);
    const valid = { key: 'item:51', nameZh: '影之哀伤', quality: 6, icon: '' };
    let call = 0;
    const fetchImpl = vi.fn(async () => {
      call += 1;
      if (call === 1) throw new Error('offline');
      return { ok: true, json: async () => [valid] } as unknown as Response;
    }) as unknown as typeof fetch;
    const client = createClient(BASE, fetchImpl);
    expect(await client.summarize(keys)).toEqual([valid]);
    expect(call).toBe(2);
  });
});
