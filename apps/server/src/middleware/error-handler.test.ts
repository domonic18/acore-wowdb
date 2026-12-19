import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { AppError } from '../errors/app-error.js';
import { errorHandler } from './error-handler.js';
import { logger } from './logger.js';

vi.mock('./logger.js', () => ({
  logger: { error: vi.fn() },
}));

interface CapturedResponse {
  readonly statusCode: number;
  readonly body: unknown;
}

function invoke(error: unknown): CapturedResponse {
  let statusCode = 0;
  let body: unknown;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as unknown as Response;
  errorHandler(error, {} as Request, res, vi.fn() as NextFunction);
  return { statusCode, body };
}

describe('errorHandler', () => {
  it('当错误为 AppError 时应按其状态码输出错误码、文案与 extra', () => {
    expect(invoke(AppError.rateLimited('请求过于频繁', 42))).toEqual({
      statusCode: 429,
      body: { error: { code: 'RATE_LIMITED', message: '请求过于频繁', retryAfterSec: 42 } },
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('当错误为 ZodError 时应输出 400 BAD_REQUEST 并附 issues', () => {
    const parsed = z.object({ id: z.number() }).safeParse({});
    const captured = invoke(parsed.error);
    expect(captured.statusCode).toBe(400);
    expect(captured.body).toMatchObject({
      error: { code: 'BAD_REQUEST', message: '请求参数不合法' },
    });
    expect((captured.body as { error: { issues: unknown[] } }).error.issues).toHaveLength(1);
  });

  it.each([
    ['entity.too.large', 413, 'PAYLOAD_TOO_LARGE', '请求体超过 64 KiB 上限'],
    ['entity.parse.failed', 400, 'INVALID_JSON', '请求体不是合法 JSON'],
    ['charset.unsupported', 400, 'BAD_REQUEST', '不支持的请求编码'],
    ['encoding.unsupported', 400, 'BAD_REQUEST', '不支持的请求编码'],
  ])('当错误为 body-parser 的 %s 时应输出 %i %s', (type, statusCode, code, message) => {
    expect(invoke({ type, status: 413, body: 'raw', limit: 65536 })).toEqual({
      statusCode,
      body: { error: { code, message } },
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('当错误未被识别时应记日志并输出 500 INTERNAL 且不泄露细节', () => {
    expect(invoke(new Error('postgres://user:secret@db/acore_wowdb'))).toEqual({
      statusCode: 500,
      body: { error: { code: 'INTERNAL', message: '服务器内部错误' } },
    });
    expect(logger.error).toHaveBeenCalledTimes(1);
  });
});
