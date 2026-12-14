import { env } from '../config/env.js';
import { getRedis } from '../db/redis.js';
import { logger } from '../middleware/logger.js';

export const DEFAULT_CACHE_TTL_SEC = 600;
export const VERSION_POLL_INTERVAL_MS = 5_000;
const VERSION_KEY_SUFFIX = 'version';

let cachedVersion = '0';
let cachedVersionAt = 0;

/** 通用定容 LRU：用于带动态参数的 Tooltip 内存缓存（不落 Redis 防键爆炸） */
export class LruCache<K, V> {
  private readonly store = new Map<K, V>();

  constructor(readonly maxSize: number) {}

  get(key: K): V | undefined {
    const value = this.store.get(key);
    if (value === undefined) return undefined;
    this.store.delete(key);
    this.store.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxSize) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, value);
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

async function getReadyRedis() {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  return redis;
}

/** 进程内每 5s 拉取一次 Redis 版本键；Redis 不可用时降级为 "0" 不阻塞主链路 */
export async function getDataVersion(): Promise<string> {
  const now = Date.now();
  if (cachedVersionAt > 0 && now - cachedVersionAt < VERSION_POLL_INTERVAL_MS) {
    return cachedVersion;
  }
  try {
    const redis = await getReadyRedis();
    const remote = await redis.get(`${env.REDIS_KEY_PREFIX}${VERSION_KEY_SUFFIX}`);
    cachedVersion = remote ?? '0';
    cachedVersionAt = now;
  } catch (error) {
    logger.warn({ err: error }, '读取 Redis 版本键失败，降级直查数据库');
    cachedVersionAt = now;
  }
  return cachedVersion;
}

/**
 * 版本化缓存读写：版本键拼进 cache key（{prefix}{segment}:{version}），
 * 同步切换更新版本键后旧缓存自然失效；null 不入缓存防穿透污染。
 */
export async function getOrSetCached<T>(
  segment: string,
  fetcher: () => Promise<T | null>,
  ttlSec = DEFAULT_CACHE_TTL_SEC,
): Promise<T | null> {
  const version = await getDataVersion();
  const fullKey = `${env.REDIS_KEY_PREFIX}${segment}:${version}`;

  try {
    const redis = await getReadyRedis();
    const raw = await redis.get(fullKey);
    if (raw !== null) {
      return JSON.parse(raw) as T;
    }
  } catch (error) {
    logger.warn({ err: error, key: fullKey }, '读取 Redis 缓存失败，回源数据库');
  }

  const fresh = await fetcher();
  if (fresh === null) return null;

  try {
    const redis = await getReadyRedis();
    await redis.set(fullKey, JSON.stringify(fresh), 'EX', ttlSec);
  } catch (error) {
    logger.warn({ err: error, key: fullKey }, '写入 Redis 缓存失败，已忽略');
  }

  return fresh;
}

export function resetCacheVersionForTest(): void {
  cachedVersion = '0';
  cachedVersionAt = 0;
}
