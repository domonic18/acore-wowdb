import { defineConfig } from 'vitest/config';

/**
 * 集成测试配置：不注入硬编码凭据，全部经 `node --env-file=../../.env` 从本地 .env 装载。
 * 连接串的库名固定重定向到同实例的 acore_wowdb_test（各测试文件的 *_test 守卫兜底），make test-integration 永远不会打到开发库
 */
function testPgUrl(): string {
  const source = process.env.WOWDB_PG_URL;
  if (!source) {
    throw new Error('缺少 WOWDB_PG_URL：请经 `node --env-file=../../.env` 装载本地 .env');
  }
  const url = new URL(source);
  url.pathname = '/acore_wowdb_test';
  url.search = '';
  return url.toString();
}

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.integration.test.ts'],
    testTimeout: 30_000,
    // 多个集成测试文件共用同一个 *_test 库与 Redis 前缀，beforeAll 会互相清表，必须串行
    fileParallelism: false,
    env: { WOWDB_PG_URL: testPgUrl() },
  },
});
