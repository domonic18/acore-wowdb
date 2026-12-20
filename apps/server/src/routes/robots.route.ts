import { Router } from 'express';

import { env } from '../config/env.js';

export const robotsRouter = Router();

/**
 * 只禁爬虫陷阱（搜索 / 对比页的查询参数空间）、后台、内部导出与 MCP；不禁 /api/v1——
 * Googlebot / Bing 渲染 SPA 时要靠它取数，禁了收录到的就是空壳。
 * 非 production（staging / 本地）整站 Disallow，避免测试环境被索引。
 */
robotsRouter.get('/robots.txt', (_req, res) => {
  const rules =
    env.APP_ENV === 'production'
      ? [
          'Allow: /',
          'Disallow: /search',
          'Disallow: /compare',
          'Disallow: /admin',
          'Disallow: /api/internal/',
          'Disallow: /api/mcp',
          'Crawl-delay: 10',
        ]
      : ['Disallow: /'];
  res
    .type('text/plain')
    .set('Cache-Control', 'public, max-age=3600')
    .send(['User-agent: *', ...rules, ''].join('\n'));
});
