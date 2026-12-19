import { env } from '../config/env.js';

/** 统一拼当前环境命名空间下的 Redis 键：redisKey('version') → `${REDIS_KEY_PREFIX}version` */
export function redisKey(suffix: string): string {
  return `${env.REDIS_KEY_PREFIX}${suffix}`;
}
