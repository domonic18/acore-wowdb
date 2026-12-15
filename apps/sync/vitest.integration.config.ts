import { defineConfig } from 'vitest/config';

/** 集成测试配置：不注入硬编码凭据，全部经 `node --env-file=../../.env` 从本地 .env 装载 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.integration.test.ts'],
    testTimeout: 60_000,
    // 物品与 NPC 管道用例共用同一 acore_wowdb_test 与 Redis 版本键且互相切表，文件必须串行
    fileParallelism: false,
  },
});
