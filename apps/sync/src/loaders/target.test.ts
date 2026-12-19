import { describe, expect, it } from 'vitest';

import { isTargetEnv, parseTarget, resolveRedisKeyPrefix, resolveTargetEnv } from './target.js';

describe('parseTarget', () => {
  it.each([
    ['当传入 staging 时应返回 staging', 'staging', 'staging'],
    ['当传入 production 时应返回 production', 'production', 'production'],
  ])('%s', (_name, input, expected) => {
    expect(parseTarget(input)).toBe(expected);
  });

  it('当取值为空时应报错', () => {
    expect(() => parseTarget(undefined)).toThrow('--target 缺少取值');
  });

  it('当取值不在白名单时应报错', () => {
    expect(() => parseTarget('development')).toThrow('--target 仅支持 staging / production');
  });

  it('当取值大小写不符时应判定为非法', () => {
    expect(isTargetEnv('Staging')).toBe(false);
  });
});

describe('resolveTargetEnv', () => {
  it('当显式指定 target 时应优先于 APP_ENV', () => {
    expect(resolveTargetEnv('staging', 'production')).toBe('staging');
    expect(resolveTargetEnv('production', 'development')).toBe('production');
  });

  it.each([
    ['当 APP_ENV 为 development 且未指定 target 时应归入 staging', 'development', 'staging'],
    ['当 APP_ENV 为 staging 且未指定 target 时应为 staging', 'staging', 'staging'],
    ['当 APP_ENV 为 production 且未指定 target 时应为 production', 'production', 'production'],
  ])('%s', (_name, appEnv, expected) => {
    expect(resolveTargetEnv(undefined, appEnv)).toBe(expected);
  });
});

describe('resolveRedisKeyPrefix', () => {
  it.each([
    ['当显式指定 staging 时应使用 staging 前缀', 'staging' as const, 'wowdb:staging:'],
    ['当显式指定 production 时应使用 production 前缀', 'production' as const, 'wowdb:production:'],
  ])('%s', (_name, target, expected) => {
    expect(resolveRedisKeyPrefix(target, 'wowdb:dev:')).toBe(expected);
  });

  it('当未指定 target 时应保留本地开发前缀', () => {
    expect(resolveRedisKeyPrefix(undefined, 'wowdb:dev:')).toBe('wowdb:dev:');
  });
});
