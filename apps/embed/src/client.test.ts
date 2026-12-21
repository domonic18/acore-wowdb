import { tooltipSocketColorSchema } from '@acore-wowdb/shared';
import { describe, expect, it, vi } from 'vitest';

import { SOCKET_COLORS, createClient } from './client.js';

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

describe('createClient.get 可选字段', () => {
  const RICH_LINES = [
    { text: '双手  斧', color: '#ffffff', right: '斧' },
    { text: '装备：暴击 +114（2.48% @ 等级 80）', color: '#1eff00', small: '（2.48% @ 等级 80）' },
    { text: '红色插槽', color: '#9d9d9d', socket: 'red', indent: 1 },
    {
      text: '职业：战士',
      color: '#ffffff',
      parts: [{ text: '职业：' }, { text: '战士', color: '#c79c6e' }],
    },
    { text: '卖价：50金', color: '#ffffff', copper: 500000 },
  ];

  it('当可选字段全部合法时应原样保留', async () => {
    const iconUrl = 'https://assets.example.test/wowdb/icons/inv_axe_113.webp';
    const { fetchImpl } = stubFetch({ ...PAYLOAD, iconUrl, lines: RICH_LINES });
    const client = createClient(BASE, fetchImpl);

    expect(await client.get('item', 49623, '')).toEqual({
      ...PAYLOAD,
      iconUrl,
      lines: RICH_LINES,
    });
  });

  it.each<[string, Record<string, unknown>]>([
    ['right 不是 text 后缀', { text: '双手  斧', right: '锤' }],
    ['right 非字符串', { text: 'x', right: 1 }],
    ['small 不是 text 后缀', { text: '装备：x', small: '（1% @ 等级 80）' }],
    ['copper 为负', { text: '卖价：1铜', copper: -1 }],
    ['copper 非整数', { text: '卖价：1铜', copper: 1.5 }],
    ['copper 非数字', { text: '卖价：1铜', copper: '50' }],
    ['socket 超出枚举', { text: '棱彩插槽', socket: 'prismatic' }],
    ['indent 超范围', { text: 'x', indent: 9 }],
    ['indent 非整数', { text: 'x', indent: '1' }],
    ['parts 拼接不等于 text', { text: '职业：战士', parts: [{ text: '职业：' }] }],
    ['parts 超过 12 段', { text: 'x', parts: Array.from({ length: 13 }, () => ({ text: '' })) }],
    ['parts 段 text 非字符串', { text: 'x', parts: [{ text: 1 }] }],
    ['parts 含 null', { text: 'x', parts: [null] }],
    ['parts 不是数组', { text: 'x', parts: '职业：' }],
    ['color 非字符串', { text: 'x', color: 7 }],
  ])('当可选字段「%s」时应只丢弃该字段并保留 text', async (_label, line) => {
    const { fetchImpl } = stubFetch({ ...PAYLOAD, lines: [line] });
    const client = createClient(BASE, fetchImpl);

    expect((await client.get('item', 49623, ''))?.lines).toEqual([{ text: line.text }]);
  });

  it('当 parts 段带非法 color 时应只丢弃该段颜色', async () => {
    const line = { text: '职业：战士', parts: [{ text: '职业：' }, { text: '战士', color: 1 }] };
    const { fetchImpl } = stubFetch({ ...PAYLOAD, lines: [line] });
    const client = createClient(BASE, fetchImpl);

    expect((await client.get('item', 49623, ''))?.lines).toEqual([
      { text: '职业：战士', parts: [{ text: '职业：' }, { text: '战士' }] },
    ]);
  });

  it('插槽色枚举应与 shared 契约一致', () => {
    expect([...SOCKET_COLORS]).toEqual(tooltipSocketColorSchema.options);
  });
});

describe('createClient.get iconUrl', () => {
  const ICON_URL = 'https://assets.example.test/wowdb/icons/inv_axe_113.webp';

  it.each<[string, unknown]>([
    ['javascript 伪协议', 'javascript:alert(1)'],
    ['data URL', 'data:image/png;base64,AAAA'],
    ['协议相对地址', '//assets.example.test/wowdb/icons/inv_axe_113.webp'],
    ['非图片扩展名', 'https://assets.example.test/wowdb/icons/inv_axe_113.svg'],
    ['带查询串', `${ICON_URL}?sign=x`],
    ['含空白', 'https://assets.example.test/wow db/inv_axe_113.webp'],
    ['超过 256 字符', `https://a.test/${'x'.repeat(250)}.png`],
    ['非字符串', 123],
  ])('当 iconUrl 为「%s」时应丢弃该字段但仍返回载荷', async (_label, iconUrl) => {
    const { fetchImpl } = stubFetch({ ...PAYLOAD, iconUrl });
    const client = createClient(BASE, fetchImpl);

    const result = await client.get('item', 49623, '');
    expect(result).toEqual(PAYLOAD);
    expect(result?.iconUrl).toBeUndefined();
  });

  it.each<[string, string]>([
    ['webp', ICON_URL],
    ['png', 'https://assets.example.test/wowdb/icons/inv_axe_113.png'],
    ['jpeg', 'https://assets.example.test/wowdb/icons/inv_axe_113.jpeg'],
    ['大写扩展名', 'https://assets.example.test/wowdb/icons/inv_axe_113.WEBP'],
  ])('当 iconUrl 为合法 %s 地址时应保留', async (_label, iconUrl) => {
    const { fetchImpl } = stubFetch({ ...PAYLOAD, iconUrl });
    const client = createClient(BASE, fetchImpl);

    expect((await client.get('item', 49623, ''))?.iconUrl).toBe(iconUrl);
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
