import type { NextFunction, Request, Response } from 'express';

import { getReadyRedis } from '../db/redis.js';
import { redisKey } from '../db/redis-key.js';
import { AppError } from '../errors/app-error.js';
import { logger } from './logger.js';

export interface IpRateLimitOptions {
  readonly domain: string;
  /** 固定数值或每次请求求值（运行期配置热更新，经 peekSystemConfig） */
  readonly rpm: number | (() => number);
}

const WINDOW_SEC = 60;
const WINDOW_MS = WINDOW_SEC * 1000;

/**
 * 分域 IP 兜底限速（固定窗口 1 分钟）：0 = 关闭；Redis 失败开放（fail-open），
 * 超限抛 429 RATE_LIMITED 并附 Retry-After / retryAfterSec；错误响应形态由各路由错误出口决定。
 */
export function createIpRateLimiter(options: IpRateLimitOptions) {
  const keyPrefix = redisKey(`rl:${options.domain}:`);
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const limit = typeof options.rpm === 'function' ? options.rpm() : options.rpm;
    if (limit === 0) {
      next();
      return;
    }
    const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const now = Date.now();
    const bucket = Math.floor(now / WINDOW_MS);
    const key = `${keyPrefix}${ip}:${bucket}`;
    let count: number;
    try {
      const redis = await getReadyRedis();
      const results = await redis
        .multi()
        .incr(key)
        .expire(key, WINDOW_SEC + 5)
        .exec();
      const first = results?.[0];
      if (!first || first[0]) {
        throw first?.[0] ?? new Error('empty multi result');
      }
      count = Number(first[1]);
    } catch (error) {
      logger.warn({ err: error, domain: options.domain }, 'IP 限速 Redis 不可用，失败开放放行');
      next();
      return;
    }
    if (count > limit) {
      const retryAfterSec = Math.max(1, Math.ceil((WINDOW_MS - (now % WINDOW_MS)) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      next(AppError.rateLimited('请求过于频繁，请稍后再试', retryAfterSec));
      return;
    }
    next();
  };
}
