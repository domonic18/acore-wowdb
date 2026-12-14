import pino from 'pino';
import { pinoHttp } from 'pino-http';

import { env } from '../config/env.js';

/** 结构化 JSON 直出 stdout（对接 SCF CLS）；令牌与 Cookie 永不落日志 */
export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    censor: '[redacted]',
  },
});

export const httpLogger = pinoHttp({
  logger,
  genReqId: (_req, res) => String(res.getHeader('x-request-id') ?? ''),
});
