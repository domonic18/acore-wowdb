import { describe, expect, it } from 'vitest';

import { VERSION_KEY_SUFFIX, redisKeyPrefixForTarget } from './redis.js';

describe('Redis 键约定', () => {
  it('当读取版本键后缀时应为 version', () => {
    expect(VERSION_KEY_SUFFIX).toBe('version');
  });

  it.each([
    ['staging', 'wowdb:staging:'],
    ['production', 'wowdb:production:'],
  ])('当目标环境为 %s 时应生成命名空间前缀 %s', (target, expected) => {
    expect(redisKeyPrefixForTarget(target)).toBe(expected);
  });

  it('当用目标前缀拼版本键时应保持单冒号分隔', () => {
    expect(`${redisKeyPrefixForTarget('staging')}${VERSION_KEY_SUFFIX}`).toBe(
      'wowdb:staging:version',
    );
  });
});
