import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  // 与 scripts/build.mjs 的 esbuild define 同源：单测直跑 src 时不经过打包
  define: {
    __EMBED_VERSION__: JSON.stringify(pkg.version),
  },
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
