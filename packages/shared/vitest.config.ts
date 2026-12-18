import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      reporter: ['text-summary'],
      // 门槛取当前实测覆盖率的整数下界（只升不降）：新代码拉低覆盖率即失败
      thresholds: {
        lines: 92,
        statements: 92,
        branches: 94,
        functions: 92,
      },
    },
  },
});
