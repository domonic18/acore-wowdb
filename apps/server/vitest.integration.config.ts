import { defineConfig } from 'vitest/config';

/** 集成测试配置：不注入硬编码凭据，全部经 `node --env-file=../../.env` 从本地 .env 装载 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.integration.test.ts'],
    testTimeout: 30_000,
    // 多个集成测试文件共用同一个 *_test 库与 Redis 前缀，beforeAll 会互相清表，必须串行
    fileParallelism: false,
  },
});
