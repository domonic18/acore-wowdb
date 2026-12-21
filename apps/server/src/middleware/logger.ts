import type { IncomingHttpHeaders } from 'node:http';

import pino from 'pino';
import { pinoHttp } from 'pino-http';

import { env } from '../config/env.js';

/** SCF 网关注入的运行期内部头（x-scf-private-environment 携带函数全部环境变量明文），不得进入日志 */
const SCF_PRIVATE_HEADER_PATTERN = /^x-scf-private-/i;

export function sanitizeLoggedHeaders(headers: IncomingHttpHeaders): IncomingHttpHeaders {
  const sanitized: IncomingHttpHeaders = {};
  for (const [name, value] of Object.entries(headers)) {
    if (!SCF_PRIVATE_HEADER_PATTERN.test(name)) {
      sanitized[name] = value;
    }
  }
  return sanitized;
}

/** pino-http 把标准序列化结果（id / method / url / headers…）交给自定义 req 序列化器，这里只替换 headers */
export function serializeRequest(req: { headers: IncomingHttpHeaders }): Record<string, unknown> {
  return { ...req, headers: sanitizeLoggedHeaders(req.headers) };
}

/** 结构化 JSON 直出 stdout（对接 SCF CLS）；令牌、Cookie、CDN 回源令牌头与网关注入的私有头永不落日志。
 *  回源令牌头保留 `[redacted]` 占位而不是整头剔除：可据此在日志里取证 CDN 已注入该头 */
export const LOG_REDACT = {
  paths: [
    'req.headers.authorization',
    'req.headers.cookie',
    'req.headers["x-edge-origin-token"]',
    'res.headers["set-cookie"]',
  ],
  censor: '[redacted]',
};

export const logger = pino({ level: env.LOG_LEVEL, redact: LOG_REDACT });

export const httpLogger = pinoHttp({
  logger,
  genReqId: (_req, res) => String(res.getHeader('x-request-id') ?? ''),
  serializers: { req: serializeRequest },
});
