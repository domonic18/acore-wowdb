export type ErrorCode = 'BAD_REQUEST' | 'UNAUTHORIZED' | 'NOT_FOUND' | 'RATE_LIMITED' | 'INTERNAL';

/** 领域错误：code → HTTP 状态码 / MCP JSON-RPC 错误码的唯一映射入口 */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(message: string): AppError {
    return new AppError('BAD_REQUEST', 400, message);
  }

  static unauthorized(message = '未授权访问'): AppError {
    return new AppError('UNAUTHORIZED', 401, message);
  }

  static notFound(message = '资源不存在'): AppError {
    return new AppError('NOT_FOUND', 404, message);
  }

  static rateLimited(message = '请求过于频繁'): AppError {
    return new AppError('RATE_LIMITED', 429, message);
  }
}
