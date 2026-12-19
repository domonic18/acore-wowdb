export type ErrorCode =
  | 'BAD_REQUEST'
  | 'INVALID_JSON'
  | 'INVALID_PARAMS'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNPROCESSABLE_ENTITY'
  | 'RATE_LIMITED'
  | 'RATE_LIMIT_UNAVAILABLE'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL';

/** 业务错误码 → JSON-RPC 2.0 数值错误码（-32700..-32603 保留段 + -320xx 服务端自定义段） */
export const JSON_RPC_ERROR_CODES: Record<ErrorCode, number> = {
  BAD_REQUEST: -32600,
  INVALID_JSON: -32700,
  INVALID_PARAMS: -32602,
  UNAUTHORIZED: -32001,
  FORBIDDEN: -32003,
  NOT_FOUND: -32004,
  METHOD_NOT_ALLOWED: -32005,
  PAYLOAD_TOO_LARGE: -32013,
  UNPROCESSABLE_ENTITY: -32022,
  RATE_LIMITED: -32029,
  RATE_LIMIT_UNAVAILABLE: -32031,
  SERVICE_UNAVAILABLE: -32032,
  INTERNAL: -32603,
};

/** 领域错误：code → HTTP 状态码 / MCP JSON-RPC 错误码的唯一映射入口 */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(message: string): AppError {
    return new AppError('BAD_REQUEST', 400, message);
  }

  static invalidJson(message = '请求体不是合法 JSON'): AppError {
    return new AppError('INVALID_JSON', 400, message);
  }

  static invalidParams(message = '请求参数不合法', issues?: unknown): AppError {
    return new AppError('INVALID_PARAMS', 400, message, issues === undefined ? {} : { issues });
  }

  static unauthorized(message = '未授权访问'): AppError {
    return new AppError('UNAUTHORIZED', 401, message);
  }

  static forbidden(message = '令牌无权执行该操作'): AppError {
    return new AppError('FORBIDDEN', 403, message);
  }

  static notFound(message = '资源不存在'): AppError {
    return new AppError('NOT_FOUND', 404, message);
  }

  static methodNotAllowed(message = '仅支持 POST 请求'): AppError {
    return new AppError('METHOD_NOT_ALLOWED', 405, message);
  }

  static payloadTooLarge(message = '请求体超过 64 KiB 上限'): AppError {
    return new AppError('PAYLOAD_TOO_LARGE', 413, message);
  }

  static unprocessableEntity(message: string): AppError {
    return new AppError('UNPROCESSABLE_ENTITY', 422, message);
  }

  static rateLimited(message = '请求过于频繁', retryAfterSec?: number): AppError {
    return new AppError(
      'RATE_LIMITED',
      429,
      message,
      retryAfterSec === undefined ? {} : { retryAfterSec },
    );
  }

  static rateLimitUnavailable(message = '限流服务暂不可用，请稍后再试'): AppError {
    return new AppError('RATE_LIMIT_UNAVAILABLE', 503, message);
  }

  static serviceUnavailable(message = '服务暂不可用，请稍后再试'): AppError {
    return new AppError('SERVICE_UNAVAILABLE', 503, message);
  }
}

/**
 * body-parser 原始错误 → AppError（REST errorHandler 与 MCP normalizeError 共用，状态码 / 文案只在此处定义）；
 * 非解析器错误返回 null，交由各出口自行兜底。
 */
export function bodyParserErrorToAppError(error: unknown): AppError | null {
  if (typeof error !== 'object' || error === null) return null;
  const type = (error as { type?: unknown }).type;
  if (type === 'entity.too.large') return AppError.payloadTooLarge();
  if (type === 'entity.parse.failed') return AppError.invalidJson();
  if (type === 'charset.unsupported' || type === 'encoding.unsupported') {
    return AppError.badRequest('不支持的请求编码');
  }
  return null;
}
