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

export async function closeRedis(): Promise<void> {
  if (!client) return;
  await client.quit();
  client = undefined;
}
