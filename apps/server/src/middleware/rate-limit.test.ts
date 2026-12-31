import type { NextFunction, Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getReadyRedis } from '../db/redis.js';
import { createIpRateLimiter } from './rate-limit.js';

vi.mock('../db/redis.js', () => ({ getReadyRedis: vi.fn() }));

const mockedGetReadyRedis = vi.mocked(getReadyRedis);

function redisWithCount(count: number): never {
  const exec = vi.fn().mockResolvedValue([
    [null, count],
    [null, 1],
  ]);
  const multi = {
    incr: vi.fn().mockReturnThis(),
    expire: vi.fn().mockReturnThis(),
    exec,
  };
  return { multi: () => multi } as unknown as never;
}

function requestOf(ip: string): Request {
  return { ip, socket: { remoteAddress: ip } } as Request;
}

function responseOf(): Response {
  return { setHeader: vi.fn() } as unknown as Response;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('IP 固定窗口限流', () => {
  it('未超过上限时应放行', async () => {
    mockedGetReadyRedis.mockResolvedValue(redisWithCount(1));
    const next = vi.fn();

    await createIpRateLimiter({ domain: 'api', rpm: 1 })(
      requestOf('127.0.0.1'),
      responseOf(),
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });

  it('超过上限时应返回稳定错误并设置 Retry-After', async () => {
    mockedGetReadyRedis.mockResolvedValue(redisWithCount(2));
    const setHeader = vi.fn();
    const response = { setHeader } as unknown as Response;
    const next = vi.fn();

    await createIpRateLimiter({ domain: 'api', rpm: 1 })(requestOf('127.0.0.1'), response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ status: 429, code: 'RATE_LIMITED' }),
    );
    expect(setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
  });

  it('上限为 0 时应完全旁路且不访问 Redis', async () => {
    const next: NextFunction = vi.fn();

    await createIpRateLimiter({ domain: 'api', rpm: 0 })(
      requestOf('127.0.0.1'),
      responseOf(),
      next,
    );

    expect(next).toHaveBeenCalledWith();
    expect(mockedGetReadyRedis).not.toHaveBeenCalled();
  });

  it('Redis 不可用时应失败开放', async () => {
    mockedGetReadyRedis.mockRejectedValue(new Error('redis unavailable'));
    const next = vi.fn();

    await createIpRateLimiter({ domain: 'api', rpm: 1 })(
      requestOf('127.0.0.1'),
      responseOf(),
      next,
    );

    expect(next).toHaveBeenCalledWith();
  });
});
