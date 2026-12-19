import { VERSION_KEY_SUFFIX } from '@acore-wowdb/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../config/env.js';
import { getReadyRedis } from '../db/redis.js';
import {
  DEFAULT_CACHE_TTL_SEC,
  LruCache,
  getOrSetCached,
  resetCacheVersionForTest,
} from './cache.service.js';

vi.mock('../db/redis.js', () => ({
  getReadyRedis: vi.fn(),
  getRedis: vi.fn(),
  closeRedis: vi.fn(),
}));

const mockedGetReadyRedis = vi.mocked(getReadyRedis);

function createFakeRedis() {
  const store = new Map<string, string>();
  return {
    store,
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
      return 'OK';
    }),
  };
}

beforeEach(() => {
  resetCacheVersionForTest();
  mockedGetReadyRedis.mockReset();
});

describe('LruCache', () => {
  it('当容量未满时应按插入顺序保存并在满员时淘汰最久未访问的键', () => {
    const cache = new LruCache<string, number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.get('a')).toBe(1);
    cache.set('c', 3);
    expect(cache.size).toBe(2);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });

  it('当覆盖已有键时应更新值且不改变容量', () => {
    const cache = new LruCache<string, number>(2);
    cache.set('a', 1);
    cache.set('a', 9);
    expect(cache.size).toBe(1);
    expect(cache.get('a')).toBe(9);
  });

  it('当 clear 后应为空', () => {
    const cache = new LruCache<string, number>(2);
    cache.set('a', 1);
    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.get('a')).toBeUndefined();
  });
});

describe('getOrSetCached', () => {
  it('当缓存未命中时应回源并以版本化键写入，再次调用时命中缓存不回源', async () => {
    const fake = createFakeRedis();
    mockedGetReadyRedis.mockResolvedValue(fake as never);
    const fetcher = vi.fn(async () => ({ ok: true }));

    await expect(getOrSetCached('seg', fetcher, 42)).resolves.toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fake.set).toHaveBeenCalledWith(
      `${env.REDIS_KEY_PREFIX}seg:0`,
      JSON.stringify({ ok: true }),
      'EX',
      42,
    );

    await expect(getOrSetCached('seg', fetcher, 42)).resolves.toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('当 Redis 存在版本键时应把版本拼进缓存键并按默认 TTL 写入', async () => {
    const fake = createFakeRedis();
    fake.store.set(`${env.REDIS_KEY_PREFIX}${VERSION_KEY_SUFFIX}`, '20261218-1');
    mockedGetReadyRedis.mockResolvedValue(fake as never);

    await expect(getOrSetCached('seg', async () => 1)).resolves.toBe(1);
    expect(fake.set).toHaveBeenCalledWith(
      `${env.REDIS_KEY_PREFIX}seg:20261218-1`,
      '1',
      'EX',
      DEFAULT_CACHE_TTL_SEC,
    );
  });

  it('当回源返回 null 时应直接返回且不写缓存', async () => {
    const fake = createFakeRedis();
    mockedGetReadyRedis.mockResolvedValue(fake as never);
    const fetcher = vi.fn(async () => null);

    await expect(getOrSetCached('seg', fetcher)).resolves.toBeNull();
    expect(fake.set).not.toHaveBeenCalled();
  });

  it('当 Redis 不可用时应降级为直回源且不抛错', async () => {
    mockedGetReadyRedis.mockRejectedValue(new Error('redis down'));
    const fetcher = vi.fn(async () => ({ v: 1 }));

    await expect(getOrSetCached('seg', fetcher)).resolves.toEqual({ v: 1 });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
