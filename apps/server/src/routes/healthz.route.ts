import { Router } from 'express';

import { env } from '../config/env.js';

export const healthzRouter = Router();

/** 探针必须零依赖、亚毫秒返回：不做数据库/Redis 探活，避免冷启动被拖慢或抖动误判 */
healthzRouter.get('/healthz', (_req, res) => {
  res.json({
    status: 'ok',
    version: env.APP_VERSION,
    buildSha: env.BUILD_SHA,
    buildTime: env.BUILD_TIME,
  });
});
