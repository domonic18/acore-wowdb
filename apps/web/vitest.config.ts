import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 测试里资产前缀钉死为空串：CI 的 workflow 级 env 注入了 VITE_ASSET_BASE_URL，
  // 不清空会让 import.meta.env 在本地与 CI 表现不一致（图标走 img 还是首字母兜底）
  define: { 'import.meta.env.VITE_ASSET_BASE_URL': JSON.stringify('') },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.tsx', 'src/**/*.test.ts'],
    exclude: ['**/*.integration.test.ts', '**/*.integration.test.tsx'],
    setupFiles: ['tests/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}'],
      reporter: ['text-summary'],
      // 门槛取当前实测覆盖率的整数下界（只升不降）
      thresholds: {
        lines: 86,
        statements: 86,
        branches: 82,
        functions: 82,
        'src/features/**': { lines: 94, statements: 94, branches: 79, functions: 78 },
      },
    },
  },
});
