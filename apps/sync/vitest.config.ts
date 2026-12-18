import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    exclude: ['**/*.integration.test.ts'],
    env: {
      NODE_ENV: 'test',
      APP_ENV: 'development',
      ACORE_WORLD_MYSQL_HOST: '127.0.0.1',
      ACORE_WORLD_MYSQL_PORT: '3306',
      ACORE_WORLD_MYSQL_USER: 'acore_readonly',
      ACORE_WORLD_MYSQL_PASSWORD: 'test',
      ACORE_WORLD_MYSQL_DATABASE: 'acore_world',
      WOWDB_PG_URL: 'postgresql://wowdb_dev:test@127.0.0.1:15432/acore_wowdb_test',
    },
  },
});
