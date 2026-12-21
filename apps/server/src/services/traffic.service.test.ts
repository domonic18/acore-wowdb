import { ENTITY_LIST_SEGMENTS, ENTITY_PATH_SEGMENTS, ENTITY_TYPES } from '@acore-wowdb/shared';
import type { IncomingHttpHeaders } from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../config/env.js';
import { getReadyRedis } from '../db/redis.js';
import { AppError } from '../errors/app-error.js';
import * as systemConfigRepo from '../repositories/system-config.repo.js';
import { resetSystemConfigCache } from './system-config.service.js';
import {
  authorizeTrafficExport,
  classifyRequest,
  disguisedBrowserEvidence,
  exportTraffic,
  isBotRequest,
  isBotUserAgent,
  isDisguisedBrowserRequest,
  normalizeIp,
  parseIsoUtc,
  recordTraffic,
  resolveTrafficRange,
} from './traffic.service.js';

vi.mock('../db/kysely.js', () => ({
  getDb: () => {
    throw new Error('unit test 无数据库');
  },
  closeDb: async () => undefined,
}));

vi.mock('../db/redis.js', () => ({
  getReadyRedis: vi.fn(),
  closeRedis: async () => undefined,
}));

// 默认模拟「读库成功但无配置行」（有效值全部来自环境变量回落），降级场景由个别用例改为 reject
vi.mock('../repositories/system-config.repo.js', () => ({
  listSystemConfigRows: vi.fn(),
  upsertSystemConfigRow: vi.fn(),
  deleteSystemConfigRow: vi.fn(),
}));

const PREFIX = env.REDIS_KEY_PREFIX;

interface FakeState {
  hashes: Map<string, Map<string, number>>;
  hll: Map<string, Set<string>>;
  expires: Array<[string, number]>;
}

function createFakeRedis() {
  const state: FakeState = { hashes: new Map(), hll: new Map(), expires: [] };
  function apply(command: string, args: unknown[]): unknown {
    const [key, ...rest] = args as [string, ...unknown[]];
    switch (command) {
      case 'hincrby': {
        const hash = state.hashes.get(key) ?? new Map<string, number>();
        const field = rest[0] as string;
        hash.set(field, (hash.get(field) ?? 0) + Number(rest[1]));
        state.hashes.set(key, hash);
        return hash.get(field);
      }
      case 'pfadd': {
        const set = state.hll.get(key) ?? new Set<string>();
        let added = 0;
        for (const element of rest) {
          if (!set.has(String(element))) added += 1;
          set.add(String(element));
        }
        state.hll.set(key, set);
        return added;
      }
      case 'expire':
        state.expires.push([key, Number(rest[0])]);
        return 1;
      case 'hgetall': {
        const hash = state.hashes.get(key);
        return hash
          ? Object.fromEntries([...hash].map(([field, value]) => [field, String(value)]))
          : {};
      }
      case 'pfcount':
        return state.hll.get(key)?.size ?? 0;
      case 'get':
        return null;
      default:
        throw new Error(`unexpected command ${command}`);
    }
  }
  function pipeline() {
    const commands: Array<[string, unknown[]]> = [];
    const chain = {
      hincrby(...args: unknown[]) {
        commands.push(['hincrby', args]);
        return chain;
      },
      pfadd(...args: unknown[]) {
        commands.push(['pfadd', args]);
        return chain;
      },
      expire(...args: unknown[]) {
        commands.push(['expire', args]);
        return chain;
      },
      hgetall(...args: unknown[]) {
        commands.push(['hgetall', args]);
        return chain;
      },
      pfcount(...args: unknown[]) {
        commands.push(['pfcount', args]);
        return chain;
      },
      get(...args: unknown[]) {
        commands.push(['get', args]);
        return chain;
      },
      exec: async () => commands.map(([command, args]) => [null, apply(command, args)]),
    };
    return chain;
  }
  return { pipeline, state };
}

const mockedGetReadyRedis = vi.mocked(getReadyRedis);
const mockedListConfigRows = vi.mocked(systemConfigRepo.listSystemConfigRows);

beforeEach(() => {
  mockedGetReadyRedis.mockReset();
  mockedListConfigRows.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  env.TRAFFIC_EXPORT_TOKEN = 'test-traffic-token';
  resetSystemConfigCache();
});

describe('classifyRequest', () => {
  it.each([
    ['/healthz', null],
    ['/api/internal/traffic', null],
    ['/api/v1/beacon', null],
    ['/api/mcp', { kind: 'mcp', route: '*' }],
    ['/api/v1/tooltip/item/25', { kind: 'tooltip', route: 'item' }],
    ['/api/v1/items?x=1', { kind: 'api', route: 'items' }],
    ['/api/v1/items/5000', { kind: 'api', route: 'items' }],
    ['/api/v1/site', { kind: 'api', route: 'site' }],
    ['/api/unknown', { kind: 'api', route: '*' }],
    ['/embed/power.js', { kind: 'embed', route: '*' }],
    ['/assets/index-abc123.js', { kind: 'static', route: 'js' }],
    ['/favicon.svg', { kind: 'static', route: 'svg' }],
    ['/', { kind: 'page', route: 'home' }],
    ['/item/25', { kind: 'page', route: 'item' }],
    ['/quest/54', { kind: 'page', route: 'quest' }],
    ['/admin/traffic', { kind: 'page', route: 'admin' }],
    ['/Item/25', { kind: 'page', route: 'item' }],
    ['/Nonsense-Path', { kind: 'other', route: '*' }],
  ])('当路径为 %s 时应归类为 %j', (path, expected) => {
    expect(classifyRequest(path)).toEqual(expected);
  });

  // 页面归类集合由 shared 的路由段派生：每种实体的列表页与详情页都必须归 page，否则统计口径与真实路由漂移
  it.each(
    ENTITY_TYPES.flatMap(
      (entityType) =>
        [
          [entityType, 'list'],
          [entityType, 'detail'],
        ] as const,
    ),
  )('当访问 %s 的 %s 页时应归类为 page/<路由段>', (entityType, page) => {
    const segment =
      page === 'list' ? ENTITY_LIST_SEGMENTS[entityType] : ENTITY_PATH_SEGMENTS[entityType];
    expect(classifyRequest(`/${segment}${page === 'detail' ? '/25' : ''}`)).toEqual({
      kind: 'page',
      route: segment,
    });
  });
});

describe('isBotUserAgent', () => {
  it.each([
    [undefined, true],
    ['', true],
    ['Googlebot/2.1', true],
    ['Baiduspider', true],
    ['curl/8.4.0', true],
    ['python-requests/2.31.0', true],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      false,
    ],
  ])('当 UA 为 %s 时应判定 bot=%s', (ua, expected) => {
    expect(isBotUserAgent(ua)).toBe(expected);
  });
});

describe('isBotRequest', () => {
  const CHROME_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
  const FIREFOX_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
  const browserHeaders = {
    'accept-encoding': 'gzip, deflate, br, zstd',
    'sec-fetch-mode': 'navigate',
    'accept-language': 'zh-CN,zh;q=0.9',
  };
  /** SCF 函数网关会把 Accept-Encoding 统一改写为 identity，其余头透传：函数侧看到的真实浏览器即此形态 */
  const gatewayBrowserHeaders = { ...browserHeaders, 'accept-encoding': 'identity' };

  it.each([
    ['Chrome UA + 仅换 UA、不带浏览器请求头（采集脚本）', true, CHROME_UA, {}],
    [
      'Chrome UA + 带 Accept-Language 但缺 Sec-Fetch-Mode',
      true,
      CHROME_UA,
      { 'accept-language': 'zh-CN' },
    ],
    [
      'Chrome UA + 带 Sec-Fetch-Mode 但缺 Accept-Language',
      true,
      CHROME_UA,
      { 'sec-fetch-mode': 'navigate' },
    ],
    ['Chrome UA + 浏览器完整请求头', false, CHROME_UA, browserHeaders],
    [
      'Chrome UA + 经函数网关（Accept-Encoding 已被改写为 identity）',
      false,
      CHROME_UA,
      gatewayBrowserHeaders,
    ],
    [
      'Firefox UA + 带 Accept-Language（Firefox 不要求 Sec-Fetch-Mode）',
      false,
      FIREFOX_UA,
      { 'accept-language': 'zh-CN' },
    ],
    [
      'Firefox UA + 缺 Accept-Language',
      true,
      FIREFOX_UA,
      { 'accept-encoding': 'gzip, deflate, br' },
    ],
    ['非浏览器 UA（MCP SDK）', false, 'undici', {}],
    ['爬虫词表 UA', true, 'Googlebot/2.1', browserHeaders],
    ['空 UA', true, undefined, browserHeaders],
  ])('当 %s 时应判定 bot=%s', (_label, expected, ua, headers) => {
    expect(isBotRequest(ua, headers)).toBe(expected);
  });
});

describe('isDisguisedBrowserRequest', () => {
  const CHROME_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
  const FIREFOX_UA =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
  const browserHeaders = {
    'accept-encoding': 'gzip, deflate, br, zstd',
    'sec-fetch-mode': 'navigate',
    'accept-language': 'zh-CN,zh;q=0.9',
  };
  const gatewayBrowserHeaders = { ...browserHeaders, 'accept-encoding': 'identity' };

  // 只有「自称浏览器却不带浏览器必有的请求头」才算伪装；诚实爬虫与空 UA 不拦，留给 robots.txt 与限流。
  // Accept-Encoding 不作判据：函数网关会把它统一改写为 identity
  it.each([
    ['Chrome UA + 不带浏览器请求头', true, CHROME_UA, {}],
    [
      'Chrome UA + 带 Accept-Language 但缺 Sec-Fetch-Mode',
      true,
      CHROME_UA,
      { 'accept-language': 'zh-CN' },
    ],
    [
      'Chrome UA + 带 Sec-Fetch-Mode 但缺 Accept-Language',
      true,
      CHROME_UA,
      { 'sec-fetch-mode': 'navigate' },
    ],
    ['Chrome UA + 浏览器完整请求头', false, CHROME_UA, browserHeaders],
    [
      'Chrome UA + 经函数网关（Accept-Encoding 为 identity，其余头齐全）',
      false,
      CHROME_UA,
      gatewayBrowserHeaders,
    ],
    [
      'Chrome UA + Sec-Fetch-Mode 为数组形式（防御性：Node 对已知头不会产生数组）',
      false,
      CHROME_UA,
      {
        'accept-language': 'zh-CN',
        'sec-fetch-mode': ['navigate'],
      } as unknown as IncomingHttpHeaders,
    ],
    ['Firefox UA + 带 Accept-Language', false, FIREFOX_UA, { 'accept-language': 'zh-CN' }],
    [
      'Firefox UA + 缺 Accept-Language',
      true,
      FIREFOX_UA,
      { 'accept-encoding': 'gzip, deflate, br' },
    ],
    ['诚实爬虫 UA', false, 'Googlebot/2.1', browserHeaders],
    ['空 UA', false, undefined, browserHeaders],
    ['非浏览器 UA', false, 'undici', {}],
  ])('当 %s 时应判定伪装=%s', (_label, expected, ua, headers) => {
    expect(isDisguisedBrowserRequest(ua, headers)).toBe(expected);
  });

  it('当命中多条规则时应按固定顺序返回 reasons 与函数侧观测值', () => {
    const evidence = disguisedBrowserEvidence(CHROME_UA, {
      'accept-encoding': 'Identity',
      accept: 'text/html',
    });
    expect(evidence.reasons).toEqual(['sec-fetch-mode', 'accept-language']);
    expect(evidence.observed).toEqual({
      acceptEncoding: 'identity',
      secFetchMode: '',
      acceptLanguage: '',
      accept: 'text/html',
    });
  });

  it('当 UA 不自称浏览器时应返回空证据（不读请求头）', () => {
    expect(disguisedBrowserEvidence('Googlebot/2.1', {})).toMatchObject({ reasons: [] });
    expect(disguisedBrowserEvidence(undefined, {})).toMatchObject({ reasons: [] });
  });
});

describe('normalizeIp', () => {
  it('当为 IPv4 映射地址时应去掉前缀', () => {
    expect(normalizeIp('::ffff:10.0.0.1')).toBe('10.0.0.1');
    expect(normalizeIp('2001:DB8::1')).toBe('2001:db8::1');
  });
});

describe('parseIsoUtc', () => {
  it('当为合法 ISO-8601 UTC 时应解析', () => {
    expect(parseIsoUtc('2026-12-18T02:00:00Z')?.toISOString()).toBe('2026-12-18T02:00:00.000Z');
    expect(parseIsoUtc('2026-12-18T02:00Z')?.toISOString()).toBe('2026-12-18T02:00:00.000Z');
    expect(parseIsoUtc('2026-12-18T02:00:00.123+00:00')?.toISOString()).toBe(
      '2026-12-18T02:00:00.123Z',
    );
  });

  it.each(['2026-12-18 02:00:00', '2026-12-18T02:00:00+08:00', 'abc', '2026-13-99T02:00:00Z'])(
    '当为 %s 时应返回 null',
    (value) => {
      expect(parseIsoUtc(value)).toBeNull();
    },
  );
});

describe('resolveTrafficRange', () => {
  const now = new Date('2026-12-18T02:35:10.000Z');

  it('当缺省时应取最近 24 个完整小时', () => {
    const range = resolveTrafficRange(undefined, undefined, now);
    expect(range.from.toISOString()).toBe('2026-12-17T02:00:00.000Z');
    expect(range.to.toISOString()).toBe('2026-12-18T02:00:00.000Z');
  });

  it('当带分钟秒时应截断到整点', () => {
    const range = resolveTrafficRange('2026-12-17T01:59:59Z', '2026-12-17T05:01:00Z', now);
    expect(range.from.toISOString()).toBe('2026-12-17T01:00:00.000Z');
    expect(range.to.toISOString()).toBe('2026-12-17T05:00:00.000Z');
  });

  it('当跨度超过 7 天时应抛 422', () => {
    expect(() =>
      resolveTrafficRange('2026-12-10T02:00:00Z', '2026-12-18T02:00:01Z', now),
    ).toThrowError(expect.objectContaining({ status: 422, code: 'UNPROCESSABLE_ENTITY' }));
  });

  it('当跨度恰好 7 天时应允许', () => {
    const range = resolveTrafficRange('2026-12-11T02:00:00Z', '2026-12-18T02:00:00Z', now);
    expect(range.to.getTime() - range.from.getTime()).toBe(7 * 24 * 3600 * 1000);
  });

  it.each([
    ['to 不晚于 from', '2026-12-18T02:00:00Z', '2026-12-18T02:00:00Z'],
    ['区间不足一小时', '2026-12-18T02:10:00Z', '2026-12-18T02:50:00Z'],
    ['from 非 ISO', 'yesterday', '2026-12-18T02:00:00Z'],
    ['to 非 UTC', '2026-12-17T02:00:00Z', '2026-12-18T10:00:00+08:00'],
    ['from 为数组', ['a', 'b'], '2026-12-18T02:00:00Z'],
  ])('当 %s 时应抛 400', (_label, from, to) => {
    expect(() => resolveTrafficRange(from, to, now)).toThrowError(
      expect.objectContaining({ status: 400, code: 'BAD_REQUEST' }),
    );
  });
});

describe('authorizeTrafficExport', () => {
  it('当读库成功且令牌未配置时应返回 disabled', async () => {
    env.TRAFFIC_EXPORT_TOKEN = '';
    resetSystemConfigCache();
    await expect(authorizeTrafficExport('Bearer anything')).resolves.toBe('disabled');
    await expect(authorizeTrafficExport(undefined)).resolves.toBe('disabled');
  });

  it('当冷实例读库失败且环境变量无令牌时应返回 unavailable 而非 disabled', async () => {
    env.TRAFFIC_EXPORT_TOKEN = '';
    resetSystemConfigCache();
    mockedListConfigRows.mockRejectedValue(new Error('db down'));
    await expect(authorizeTrafficExport('Bearer anything')).resolves.toBe('unavailable');
    await expect(authorizeTrafficExport(undefined)).resolves.toBe('unavailable');
  });

  it('当冷实例读库失败但环境变量有令牌时应按环境变量回落鉴权', async () => {
    resetSystemConfigCache();
    mockedListConfigRows.mockRejectedValue(new Error('db down'));
    await expect(authorizeTrafficExport('Bearer test-traffic-token')).resolves.toBe('ok');
    await expect(authorizeTrafficExport('Bearer nope')).resolves.toBe('unauthorized');
  });

  it('当 Bearer 匹配时应返回 ok', async () => {
    await expect(authorizeTrafficExport('Bearer test-traffic-token')).resolves.toBe('ok');
  });

  it.each([
    ['缺失', undefined],
    ['非 Bearer', 'Basic abc'],
    ['小写 bearer scheme', 'bearer test-traffic-token'],
    ['错误令牌', 'Bearer wrong-token'],
    ['空令牌', 'Bearer '],
    ['令牌含空格', 'Bearer test traffic token'],
  ])('当 %s 时应返回 unauthorized', async (_label, header) => {
    await expect(authorizeTrafficExport(header)).resolves.toBe('unauthorized');
  });
});

describe('recordTraffic', () => {
  it('当 Redis 可用时应在同一 pipeline 写小时桶、日 UV 与过期', async () => {
    const fake = createFakeRedis();
    mockedGetReadyRedis.mockResolvedValue(fake as never);

    await recordTraffic({
      at: new Date('2026-12-18T01:20:30.000Z'),
      kind: 'page',
      route: 'item',
      status: 200,
      bot: false,
      ip: '10.0.0.1',
    });
    await recordTraffic({
      at: new Date('2026-12-18T01:59:59.000Z'),
      kind: 'page',
      route: 'item',
      status: 404,
      bot: true,
      ip: '10.0.0.1',
    });

    const hour = fake.state.hashes.get(`${PREFIX}traffic:h:2026121801`);
    expect(hour).toBeDefined();
    expect(Object.fromEntries(hour ?? [])).toEqual({ 'page|item|2|0': 1, 'page|item|4|1': 1 });

    const uv = fake.state.hll.get(`${PREFIX}traffic:uv:2026-12-18:page:0`);
    const uvBot = fake.state.hll.get(`${PREFIX}traffic:uv:2026-12-18:page:1`);
    expect(uv?.size).toBe(1);
    expect(uvBot?.size).toBe(1);
    for (const visitor of uv ?? []) {
      expect(visitor).not.toContain('10.0.0.1');
      expect(visitor).toHaveLength(44);
    }
    const expireKeys = new Set(fake.state.expires.map(([key]) => key));
    expect(expireKeys).toEqual(
      new Set([
        `${PREFIX}traffic:h:2026121801`,
        `${PREFIX}traffic:uv:2026-12-18:page:0`,
        `${PREFIX}traffic:uv:2026-12-18:page:1`,
      ]),
    );
    expect(fake.state.expires.every(([, seconds]) => seconds === 35 * 24 * 3600)).toBe(true);
  });

  it('当同一访客同日多次请求时 UV 只记一次', async () => {
    const fake = createFakeRedis();
    mockedGetReadyRedis.mockResolvedValue(fake as never);
    const base = { kind: 'api' as const, route: 'items', status: 200, bot: false, ip: '10.0.0.9' };
    await recordTraffic({ ...base, at: new Date('2026-12-18T03:00:00Z') });
    await recordTraffic({ ...base, at: new Date('2026-12-18T04:00:00Z') });

    expect(fake.state.hll.get(`${PREFIX}traffic:uv:2026-12-18:api:0`)?.size).toBe(1);
    expect(fake.state.hashes.get(`${PREFIX}traffic:h:2026121803`)).toBeDefined();
    expect(fake.state.hashes.get(`${PREFIX}traffic:h:2026121804`)).toBeDefined();
  });

  it('当 Redis 不可用时不应抛错', async () => {
    mockedGetReadyRedis.mockRejectedValue(new Error('connection refused'));
    await expect(
      recordTraffic({
        at: new Date(),
        kind: 'page',
        route: 'home',
        status: 200,
        bot: false,
        ip: 'x',
      }),
    ).resolves.toBeUndefined();
  });
});

describe('exportTraffic', () => {
  it('当区间内有多小时数据时应只含有数据的小时并标记当前小时 partial', async () => {
    const fake = createFakeRedis();
    mockedGetReadyRedis.mockResolvedValue(fake as never);
    const base = { kind: 'page' as const, route: 'item', status: 200, bot: false, ip: '10.0.0.1' };
    await recordTraffic({ ...base, at: new Date('2026-12-18T00:10:00Z') });
    await recordTraffic({ ...base, at: new Date('2026-12-18T00:40:00Z') });
    await recordTraffic({ ...base, at: new Date('2026-12-18T02:10:00Z') });
    await recordTraffic({
      ...base,
      kind: 'api',
      route: 'items',
      at: new Date('2026-12-18T02:30:00Z'),
      ip: '10.0.0.2',
      bot: true,
    });

    const payload = await exportTraffic(
      { from: new Date('2026-12-17T23:00:00Z'), to: new Date('2026-12-18T03:00:00Z') },
      new Date('2026-12-18T02:35:00Z'),
    );

    expect(payload.version).toBe(1);
    expect(payload.service).toBe('acore-wowdb');
    expect(payload.generatedAt).toBe('2026-12-18T02:35:00.000Z');
    expect(payload.range).toEqual({
      from: '2026-12-17T23:00:00.000Z',
      to: '2026-12-18T03:00:00.000Z',
    });
    expect(payload.hours).toHaveLength(2);
    expect(payload.hours[0]).toEqual({
      hour: '2026-12-18T00:00:00.000Z',
      partial: false,
      rows: [{ kind: 'page', route: 'item', status: 2, bot: false, pv: 2 }],
    });
    expect(payload.hours[1]?.partial).toBe(true);
    expect(payload.hours[1]?.rows).toEqual([
      { kind: 'api', route: 'items', status: 2, bot: true, pv: 1 },
      { kind: 'page', route: 'item', status: 2, bot: false, pv: 1 },
    ]);
    expect(payload.days).toEqual([
      { day: '2026-12-18', kind: 'page', route: '*', bot: false, uv: 1 },
      { day: '2026-12-18', kind: 'api', route: '*', bot: true, uv: 1 },
    ]);
  });

  it('当区间内无数据时应返回空数组', async () => {
    const fake = createFakeRedis();
    mockedGetReadyRedis.mockResolvedValue(fake as never);
    const payload = await exportTraffic({
      from: new Date('2026-12-17T23:00:00Z'),
      to: new Date('2026-12-18T03:00:00Z'),
    });
    expect(payload.hours).toEqual([]);
    expect(payload.days).toEqual([]);
  });

  it('当 Redis 不可用时应在读取阶段抛 503 且不泄漏内部错误', async () => {
    mockedGetReadyRedis.mockRejectedValue(new Error('connection refused'));
    const error = await exportTraffic({
      from: new Date('2026-12-17T23:00:00Z'),
      to: new Date('2026-12-18T03:00:00Z'),
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE' });
  });
});
