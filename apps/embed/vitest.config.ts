import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    exclude: ['**/*.integration.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      reporter: ['text-summary'],
      // 门槛取当前实测覆盖率的整数下界（只升不降）
      thresholds: {
        lines: 91,
        statements: 91,
        branches: 80,
        functions: 93,
      },
    },
  },
});
