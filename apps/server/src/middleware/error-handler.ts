import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

import { AppError } from '../errors/app-error.js';
import { logger } from './logger.js';

/** 统一错误兜底：对外只暴露稳定错误码与文案，内部细节仅进日志 */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof AppError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: { code: 'BAD_REQUEST', message: '请求参数不合法', issues: error.issues },
    });
    return;
  }

  logger.error({ err: error }, '未捕获异常');
  res.status(500).json({ error: { code: 'INTERNAL', message: '服务器内部错误' } });
}
