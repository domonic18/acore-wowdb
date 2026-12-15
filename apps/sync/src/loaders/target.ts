import type { TargetEnv } from './sync-runs.js';

export const TARGET_ENVS = ['staging', 'production'] as const satisfies readonly TargetEnv[];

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

/** 未显式指定时按 APP_ENV 推导；本地 development 归入 staging（target_env ENUM 无 development） */
export function resolveTargetEnv(target: TargetEnv | undefined, appEnv: string): TargetEnv {
  if (target) return target;
  return appEnv === 'production' ? 'production' : 'staging';
}

/**
 * 版本键前缀必须与目标环境服务端的 REDIS_KEY_PREFIX 完全一致，否则版本写进错误命名空间，
 * 服务端读不到版本、版本化缓存失效静默失效（只剩 TTL）。显式 --target 时前缀由 target 唯一决定。
 */
export function resolveRedisKeyPrefix(target: TargetEnv | undefined, devPrefix: string): string {
  return target ? `wowdb:${target}:` : devPrefix;
}
