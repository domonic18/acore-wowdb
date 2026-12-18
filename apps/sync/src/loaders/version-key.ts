import { VERSION_KEY_SUFFIX } from '@acore-wowdb/shared';
import { Redis } from 'ioredis';

/**
 * 刷新缓存版本键：服务端进程内每 5 秒读取一次并拼进缓存 key，版本一变全量自然失效。
 * REDIS_URL 缺省（如纯本地无 Redis）时跳过并返回 false。
 */
export async function publishSyncVersion(
  redisUrl: string | undefined,
  keyPrefix: string,
  syncVersion: string,
): Promise<boolean> {
  if (!redisUrl) return false;
  const redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
  try {
    await redis.connect();
    await redis.set(`${keyPrefix}${VERSION_KEY_SUFFIX}`, syncVersion);
    return true;
  } finally {
    redis.disconnect();
  }
}
