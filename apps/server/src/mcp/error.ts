import type { Response } from 'express';

import { AppError, JSON_RPC_ERROR_CODES, bodyParserErrorToAppError } from '../errors/app-error.js';
import { logger } from '../middleware/logger.js';

export type JsonRpcId = string | number | null;

export function extractJsonRpcId(body: unknown): JsonRpcId {
  let raw: unknown = body;
  if (Buffer.isBuffer(raw)) {
    try {
      raw = JSON.parse(raw.toString('utf8'));
    } catch {
      return null;
    }
  } else if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = (raw as Record<string, unknown>).id;
  if (typeof id === 'string' || typeof id === 'number' || id === null) return id;
  return null;
}

/** Zod issues → `data.issues[]` 的稳定形态（path 以点号连接），闸门预校验与工具执行两处共用 */
export function formatZodIssues(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
) {
  return issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
}

function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const parserError = bodyParserErrorToAppError(error);
  if (parserError) return parserError;
  logger.error({ err: error }, 'MCP 请求处理失败');
  return new AppError('INTERNAL', 500, '服务内部错误');
}

/** MCP 统一错误出口：AppError → JSON-RPC 2.0 错误信封（附加 data.code 与 retryAfterSec） */
export function sendMcpError(res: Response, error: unknown, id: JsonRpcId = null): void {
  const appError = normalizeError(error);
  if (res.headersSent) {
    res.end();
    return;
  }
  const { retryAfterSec } = appError.extra;
  if (typeof retryAfterSec === 'number') {
    res.setHeader('Retry-After', String(retryAfterSec));
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(appError.status).json({
    jsonrpc: '2.0',
    id,
    error: {
      code: JSON_RPC_ERROR_CODES[appError.code],
      message: appError.message,
      data: { code: appError.code, ...appError.extra },
    },
  });
}
