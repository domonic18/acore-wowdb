import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';

import { corsAllowedOrigins } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { httpLogger } from './middleware/logger.js';
import { requestId } from './middleware/request-id.js';
import { healthzRouter } from './routes/healthz.route.js';

/** Express 组装工厂：只装配不监听，供集成测试零端口冲突复用 */
export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  // SCF / API 网关反向代理后需按 X-Forwarded-For 取真实客户端 IP（限流与审计依赖）
  app.set('trust proxy', true);

  app.use(requestId);
  app.use(httpLogger);
  app.use(helmet());
  app.use(cors({ origin: corsAllowedOrigins.length > 0 ? corsAllowedOrigins : false }));
  app.use(express.json({ limit: '64kb' }));

  app.use(healthzRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: '资源不存在' } });
  });
  app.use(errorHandler);

  return app;
}
