import js from '@eslint/js';
import prettierConfig from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tseslint from 'typescript-eslint';

const WEB_SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'apps/web/src');

/**
 * apps/web 分层闸门（层级序见 apps/web/CLAUDE.md「依赖方向」）：
 * app → features/<domain> → components → lib 只能向下依赖；features 之间互不引用；
 * 唯一特许 components/SiteSearchBox → features/search。
 * 相对导入的 source 串看不出目标层，所以按解析后的真实路径判定，而不是 no-restricted-imports 的通配。
 */
const WEB_LAYERS = ['app', 'features', 'components', 'lib'];
const SEARCH_BOX_PATH = path.join('components', 'SiteSearchBox.tsx');

const wowdbWebLayerBoundaries = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      crossFeature:
        'features/{{from}} 禁止导入 features/{{to}}：跨域复用必须下沉到 components/ 或 lib/。',
      upward:
        'apps/web 只能向下依赖（app → features → components → lib）：{{from}}/ 禁止导入 {{to}}。',
    },
  },
  create(context) {
    const segmentsOf = (file) => path.relative(WEB_SRC_DIR, file).split(path.sep);
    const from = segmentsOf(context.filename);
    const check = (node, source) => {
      if (typeof source !== 'string' || !source.startsWith('.')) return;
      const to = segmentsOf(path.resolve(path.dirname(context.filename), source));
      if (from[0] === 'features' && to[0] === 'features' && to[1] !== from[1]) {
        context.report({ node, messageId: 'crossFeature', data: { from: from[1], to: to[1] } });
      }
      const isSearchBoxExemption =
        from.join(path.sep) === SEARCH_BOX_PATH && to[0] === 'features' && to[1] === 'search';
      const rankFrom = WEB_LAYERS.indexOf(from[0]);
      const rankTo = WEB_LAYERS.indexOf(to[0]);
      // rank -1 = src 根（main.tsx 组装根）或 web/src 之外，不受层级序约束
      if (isSearchBoxExemption || rankFrom < 0 || rankTo < 0 || rankTo >= rankFrom) return;
      context.report({
        node,
        messageId: 'upward',
        data: { from: from[0], to: to[0] === 'features' ? `features/${to[1]}` : to[0] },
      });
    };
    return {
      ImportDeclaration: (node) => check(node, node.source.value),
      ExportAllDeclaration: (node) => check(node, node.source.value),
      ExportNamedDeclaration: (node) => check(node, node.source?.value),
      ImportExpression: (node) =>
        check(node, node.source.type === 'Literal' ? node.source.value : undefined),
    };
  },
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      'coverage/**',
      'workspace/**',
      'scripts/deploy/node_modules/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['packages/*/src/**/*.{ts,tsx}', 'apps/*/src/**/*.{ts,tsx}'],
    ignores: ['**/src/config/env.ts', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: '环境变量必须经 src/config/env.ts 统一校验装载，禁止业务模块散读 process.env。',
        },
      ],
    },
  },
  {
    files: ['packages/shared/src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-dom',
                'express',
                'kysely',
                'mysql2*',
                'pg',
                'ioredis',
                'node:*',
                'fs',
                'fs/promises',
                'path',
                '@acore-wowdb/*',
              ],
              message: '@acore-wowdb/shared 仅允许零框架纯契约（仅依赖 zod）。',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/db/src/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-dom',
                'express',
                '@acore-wowdb/web',
                '@acore-wowdb/embed',
                '@acore-wowdb/server',
                '@acore-wowdb/sync',
                'mysql2*',
                'pg',
                'ioredis',
              ],
              message:
                '@acore-wowdb/db 仅维护数据库 Schema 与表清单，禁止依赖应用层包或数据库驱动。',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@acore-wowdb/db',
                '@acore-wowdb/server',
                '@acore-wowdb/sync',
                'express',
                'kysely',
                'mysql2*',
                'pg',
                'ioredis',
                'node:*',
                'fs',
                'fs/promises',
                'path',
              ],
              message: 'apps/web 禁止导入服务端、数据库或 Node 运行时模块。',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]',
          message: 'apps/web 严禁使用 dangerouslySetInnerHTML，须结构化渲染防 XSS。',
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          property: 'innerHTML',
          message: 'apps/web 严禁使用 innerHTML，须结构化渲染防 XSS。',
        },
        {
          property: 'outerHTML',
          message: 'apps/web 严禁使用 outerHTML，须结构化渲染防 XSS。',
        },
        {
          object: 'document',
          property: 'write',
          message: 'apps/web 严禁使用 document.write。',
        },
      ],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    plugins: {
      'wowdb-web': { rules: { 'layer-boundaries': wowdbWebLayerBoundaries } },
    },
    rules: {
      'wowdb-web/layer-boundaries': 'error',
    },
  },
  {
    files: ['apps/embed/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@acore-wowdb/shared',
              allowTypeImports: true,
              message:
                'apps/embed 仅允许对 @acore-wowdb/shared 使用 import type，保持零运行时依赖。',
            },
          ],
          patterns: [
            {
              group: [
                'react',
                'react-dom',
                'zod',
                'express',
                'kysely',
                'mysql2*',
                'pg',
                'ioredis',
                'node:*',
                'fs',
                'fs/promises',
                'path',
                '@acore-wowdb/db',
                '@acore-wowdb/server',
                '@acore-wowdb/sync',
                '@acore-wowdb/web',
              ],
              message: 'apps/embed 必须保持零运行时三方依赖。',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          property: 'innerHTML',
          message: 'apps/embed 严禁使用 innerHTML，须使用 DOM API 与 textContent 构建。',
        },
        {
          property: 'outerHTML',
          message: 'apps/embed 严禁使用 outerHTML，须使用 DOM API 构建。',
        },
        {
          object: 'document',
          property: 'write',
          message: 'apps/embed 严禁使用 document.write。',
        },
      ],
    },
  },
  {
    files: ['apps/server/src/**/*.ts'],
    ignores: ['apps/server/src/cli/**/*.ts', '**/*.test.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      'no-console': 'error',
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@acore-wowdb/sync', '@acore-wowdb/web', '@acore-wowdb/embed', 'mysql2*'],
              message: 'apps/server 禁止依赖离线同步器、前端包或 MySQL 驱动（线上只读派生库）。',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/server/src/routes/**/*.ts', 'apps/server/src/mcp/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/repositories/**', '**/db/**'],
              message: 'routes 与 mcp 层禁止直连 repositories 或 db，必须经 services 层调用。',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/sync/src/**/*.ts'],
    ignores: ['apps/sync/src/cli/**/*.ts', '**/*.test.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      'no-console': 'error',
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@acore-wowdb/server', '@acore-wowdb/web', '@acore-wowdb/embed'],
              message: 'apps/sync 禁止依赖 apps/server 或前端包。',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs', 'apps/*/scripts/**/*.mjs'],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettierConfig,
);
