import { describe, expect, it } from 'vitest';

import { AppError, bodyParserErrorToAppError } from './app-error.js';

describe('bodyParserErrorToAppError', () => {
  it.each([
    ['entity.too.large', 413, 'PAYLOAD_TOO_LARGE', '请求体超过 64 KiB 上限'],
    ['entity.parse.failed', 400, 'INVALID_JSON', '请求体不是合法 JSON'],
    ['charset.unsupported', 400, 'BAD_REQUEST', '不支持的请求编码'],
    ['encoding.unsupported', 400, 'BAD_REQUEST', '不支持的请求编码'],
  ])('当 body-parser 错误类型为 %s 时应映射为 %i %s', (type, status, code, message) => {
    const appError = bodyParserErrorToAppError({ type, status: 413 });
    expect(appError).toBeInstanceOf(AppError);
    expect(appError).toMatchObject({ code, status, extra: {} });
    expect(appError?.message).toBe(message);
  });

  it('当错误缺少 status 字段时应仍按 type 识别', () => {
    expect(bodyParserErrorToAppError({ type: 'entity.parse.failed' })).toMatchObject({
      code: 'INVALID_JSON',
      status: 400,
    });
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['字符串', 'entity.too.large'],
    ['数字', 42],
    ['其它 type 的对象', { type: 'other', status: 400 }],
    ['普通 Error', new Error('boom')],
    ['空对象', {}],
  ])('当传入%s时应视为非 body-parser 错误并返回 null', (_label, error) => {
    expect(bodyParserErrorToAppError(error)).toBeNull();
  });
});
