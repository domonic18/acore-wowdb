import { ENTITY_LIST_SEGMENTS, ENTITY_PATH_SEGMENTS } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

const ROUTE_PATH_PATTERN = /<Route\b[^>]*\bpath="([^"]+)"/g;

/** 路由是 web 的真相源，这里只读 App.tsx 源码抽 <Route path>，不渲染组件 */
function routePaths(): readonly string[] {
  const sources = import.meta.glob('./App.tsx', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  const source = sources['./App.tsx'] ?? '';
  expect(source, 'App.tsx 源码应可经 import.meta.glob ?raw 读取').not.toBe('');
  return [...source.matchAll(ROUTE_PATH_PATTERN)].map((match) => match[1] ?? '');
}

function detailRoutePaths(): readonly string[] {
  return routePaths().filter((routePath) => routePath.endsWith('/:id'));
}

describe('实体路由段 ↔ App.tsx 详情路由契约', () => {
  it('当解析 App.tsx 时应至少登记一条 /:id 详情路由', () => {
    expect(detailRoutePaths().length).toBeGreaterThan(0);
  });

  // MCP / Tooltip / 搜索都用 ENTITY_PATH_SEGMENTS 拼详情页 URL：段在 web 没有对应路由就是死链
  it.each(Object.entries(ENTITY_PATH_SEGMENTS))(
    '当按 %s 的路由段生成详情链接时应命中 /%s/:id',
    (entityType, segment) => {
      expect(detailRoutePaths(), `${entityType} → /${segment}/:id`).toContain(`/${segment}/:id`);
    },
  );
});

describe('实体路由段 ↔ App.tsx 列表路由契约', () => {
  // AoWoW 兼容重定向（/?items=2 → /items）与访问统计页面归类都按 ENTITY_LIST_SEGMENTS 取段：web 没有对应路由即死链 / 归类漂移
  it.each(Object.entries(ENTITY_LIST_SEGMENTS))(
    '当按 %s 的列表段重定向时应命中 /%s',
    (entityType, segment) => {
      expect(routePaths(), `${entityType} → /${segment}`).toContain(`/${segment}`);
    },
  );
});
