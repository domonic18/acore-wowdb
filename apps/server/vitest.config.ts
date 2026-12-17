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
      WOWDB_MYSQL_HOST: '127.0.0.1',
      WOWDB_MYSQL_PORT: '3306',
      WOWDB_MYSQL_USER: 'root',
      WOWDB_MYSQL_PASSWORD: 'test',
      WOWDB_MYSQL_DATABASE: 'acore_wowdb_test',
      REDIS_URL: 'redis://127.0.0.1:6379/1',
      REDIS_KEY_PREFIX: 'wowdb:test:',
      PUBLIC_BASE_URL: 'http://127.0.0.1:9000',
      CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
      MCP_IP_RPM: '120',
      MCP_AUDIT_TIMEOUT_MS: '500',
      TRAFFIC_EXPORT_TOKEN: 'test-traffic-token',
      // 单测零网络：采集默认旁路，避免未 mock Redis 的用例在响应后真连本地 Redis；采集行为在 middleware/traffic.test.ts 内显式开启
      TRAFFIC_TRACK_ENABLED: 'false',
      APP_VERSION: '0.1.0-test',
      BUILD_SHA: 'test',
      BUILD_TIME: '1970-01-01T00:00:00Z',
    },
  },
});
