import {
  SYNC_TARGET_ENVS,
  redisKeyPrefixForTarget,
  resolveSyncTargetEnv,
} from '@acore-wowdb/shared';

import type { TargetEnv } from './sync-runs.js';

export const TARGET_ENVS = SYNC_TARGET_ENVS satisfies readonly TargetEnv[];

export function isTargetEnv(value: string): value is TargetEnv {
  return (TARGET_ENVS as readonly string[]).includes(value);
}

export function parseTarget(value: string | undefined): TargetEnv {
  if (value === undefined) throw new Error('--target 缺少取值');
  if (!isTargetEnv(value)) {
    throw new Error(`--target 仅支持 ${TARGET_ENVS.join(' / ')}，收到：${value}`);
  }
  return value;
}

/** 未显式指定时按 APP_ENV 推导（development 归入 staging，与 server 站点元信息查询共用 shared 口径） */
export function resolveTargetEnv(target: TargetEnv | undefined, appEnv: string): TargetEnv {
  if (target) return target;
  return resolveSyncTargetEnv(appEnv);
}

/**
 * 版本键前缀必须与目标环境服务端的 REDIS_KEY_PREFIX 完全一致，否则版本写进错误命名空间，
 * 服务端读不到版本、版本化缓存失效静默失效（只剩 TTL）。显式 --target 时前缀由 shared 的 redisKeyPrefixForTarget 唯一决定。
 */
export function resolveRedisKeyPrefix(target: TargetEnv | undefined, devPrefix: string): string {
  return target ? redisKeyPrefixForTarget(target) : devPrefix;
}
