import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

import { AppError } from '../errors/app-error.js';
import { logger } from './logger.js';

type BodyParserErrorType = 'entity.parse.failed' | 'entity.too.large' | 'charset.unsupported';

function bodyParserErrorType(error: unknown): BodyParserErrorType | null {
  if (typeof error !== 'object' || error === null) return null;
  const candidate = error as { type?: unknown; status?: unknown; statusCode?: unknown };
  const status = candidate.status ?? candidate.statusCode;
  if (typeof status !== 'number') return null;
  if (candidate.type === 'entity.too.large') return 'entity.too.large';
  if (candidate.type === 'entity.parse.failed') return 'entity.parse.failed';
  if (candidate.type === 'charset.unsupported') return 'charset.unsupported';
  return null;
}

/** 统一错误兜底：对外只暴露稳定错误码与文案，内部细节仅进日志 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof AppError) {
    res.status(error.status).json({
      error: { code: error.code, message: error.message, ...error.extra },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: { code: 'BAD_REQUEST', message: '请求参数不合法', issues: error.issues },
    });
    return;
  }

  const parserError = bodyParserErrorType(error);
  if (parserError === 'entity.too.large') {
    res
      .status(413)
      .json({ error: { code: 'PAYLOAD_TOO_LARGE', message: '请求体超过 64 KiB 上限' } });
    return;
  }
  if (parserError === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'INVALID_JSON', message: '请求体不是合法 JSON' } });
    return;
  }
  if (parserError === 'charset.unsupported') {
    res.status(400).json({ error: { code: 'BAD_REQUEST', message: '不支持的请求编码' } });
    return;
  }

  logger.error({ err: error }, '未捕获异常');
  res.status(500).json({ error: { code: 'INTERNAL', message: '服务器内部错误' } });
}
