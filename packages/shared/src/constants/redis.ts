/**
 * server 与 sync 共用的 Redis 键约定。
 * 版本键 = 命名空间前缀 + VERSION_KEY_SUFFIX：同步器切表后写入、服务端每 5 秒轮询，版本一变全量版本化缓存自然失效。
 * 同步器 --target 写入的版本键前缀必须与环境服务端的 REDIS_KEY_PREFIX 完全一致，
 * 否则版本写进错误命名空间，服务端读不到新版本（缓存失效只剩 TTL）。
 */

export const VERSION_KEY_SUFFIX = 'version';

/** 目标环境（staging / production）的 Redis 键命名空间前缀（wowdb:staging: / wowdb:production:） */
export function redisKeyPrefixForTarget(target: string): string {
  return `wowdb:${target}:`;
}
