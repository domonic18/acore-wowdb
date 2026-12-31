import { defineConfig } from 'vitest/config';

/**
 * 集成测试配置：不注入硬编码凭据，全部经 `node --env-file=../../.env` 从本地 .env 装载。
 * 连接串的库名重定向到 <基名>_test（基名 = WOWDB_PG_URL 的库名去掉末尾 _test，与 init/01-init.sh 的建库规则互逆；
 * 各测试文件的 *_test 守卫兜底），make test-integration 永远不会打到开发库
 */
function testPgUrl(): string {
  const source = process.env.WOWDB_PG_URL;
  if (!source) {
    throw new Error('缺少 WOWDB_PG_URL：请经 `node --env-file=../../.env` 装载本地 .env');
  }
  const url = new URL(source);
  const base = decodeURIComponent(url.pathname.replace(/^\/+/, '')).replace(/_test$/, '');
  if (!base) {
    throw new Error(`WOWDB_PG_URL 的库名非法：${url.pathname}`);
  }
  url.pathname = `/${base}_test`;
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
    env: { WOWDB_PG_URL: testPgUrl(), API_IP_RPM: '0' },
  },
});
