import { VERSION_KEY_SUFFIX } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { env } from '../config/env.js';
import { redisKey } from './redis-key.js';

describe('redisKey', () => {
  it('当拼接版本键时应等于根前缀直接拼接 version', () => {
    expect(redisKey(VERSION_KEY_SUFFIX)).toBe(`${env.REDIS_KEY_PREFIX}${VERSION_KEY_SUFFIX}`);
  });

  it('当拼接任意后缀时应只前置当前环境命名空间前缀', () => {
    expect(redisKey('traffic:h:2026121800')).toBe(`${env.REDIS_KEY_PREFIX}traffic:h:2026121800`);
  });
});
