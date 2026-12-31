import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    exclude: ['**/*.integration.test.ts'],
    // env.ts 在模块加载时 fail-fast 校验，测试所需配置在此一次性注入
    env: {
      NODE_ENV: 'test',
      APP_ENV: 'development',
      HOST: '127.0.0.1',
      PORT: '9000',
      LOG_LEVEL: 'silent',
      WOWDB_PG_URL: 'postgresql://wowdb_dev:test@127.0.0.1:15432/acore_wowdb_test',
      REDIS_URL: 'redis://127.0.0.1:6379/1',
      REDIS_KEY_PREFIX: 'wowdb:test:',
      PUBLIC_BASE_URL: 'http://127.0.0.1:9000',
      CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
      MCP_IP_RPM: '120',
      MCP_AUDIT_TIMEOUT_MS: '500',
      // 普通 API 限流在专项用例中显式开启；其余历史单测继续以无 Redis 降级形态运行
      API_IP_RPM: '0',
      TRAFFIC_EXPORT_TOKEN: 'test-traffic-token',
      // 单测零网络：采集默认旁路，避免未 mock Redis 的用例在响应后真连本地 Redis；采集行为在 middleware/traffic.test.ts 内显式开启
      TRAFFIC_TRACK_ENABLED: 'false',
      APP_VERSION: '0.1.0-test',
      BUILD_SHA: 'test',
      BUILD_TIME: '1970-01-01T00:00:00Z',
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      reporter: ['text-summary'],
      // 门槛取当前实测覆盖率的整数下界（只升不降）；repositories / mcp 深路径主要由真库集成测试覆盖，单测门槛只防回退
      thresholds: {
        lines: 42,
        statements: 42,
        branches: 84,
        functions: 40,
        'src/mcp/**': { lines: 39, statements: 39, branches: 80, functions: 39 },
        'src/services/**': { lines: 62, statements: 62, branches: 88, functions: 48 },
        'src/services/tooltip.service.ts': {
          lines: 80,
          statements: 80,
          branches: 83,
          functions: 66,
        },
        'src/repositories/**': { lines: 16, statements: 16, branches: 90, functions: 16 },
      },
    },
  },
});
