import { Redis } from 'ioredis';

import { env } from '../config/env.js';

let client: Redis | undefined;

/** 惰性连接：缓存与限流全托管 Redis，进程内不持有长连接状态 */
export function getRedis(): Redis {
  if (!client) {
    client = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
    });
  }
  return client;
}

/** 惰性建连并确保可用：enableOfflineQueue=false 下首次命令前必须先显式 connect */
export async function getReadyRedis(): Promise<Redis> {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  return redis;
}

export async function closeRedis(): Promise<void> {
  if (!client) return;
  await client.quit();
  client = undefined;
}
