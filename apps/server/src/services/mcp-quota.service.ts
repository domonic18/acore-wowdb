import { env } from '../config/env.js';
import { getReadyRedis } from '../db/redis.js';
import { AppError } from '../errors/app-error.js';
import { logger } from '../middleware/logger.js';

const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface BeijingDayWindow {
  /** 北京时间日期 YYYY-MM-DD */
  readonly dateKey: string;
  /** 距离北京时间次日零点的秒数（日配额重置剩余时间） */
  readonly secondsToMidnight: number;
}

/** 令牌日配额按北京时间（UTC+8）日切，与容器时区无关 */
export function beijingDayWindow(nowMs: number): BeijingDayWindow {
  const shifted = nowMs + BEIJING_OFFSET_MS;
  const dayStart = Math.floor(shifted / DAY_MS) * DAY_MS;
  const dateKey = new Date(dayStart).toISOString().slice(0, 10);
  const secondsToMidnight = Math.max(1, Math.ceil((dayStart + DAY_MS - shifted) / 1000));
  return { dateKey, secondsToMidnight };
}

export interface ConsumeTokenQuotaInput {
  readonly tokenId: number;
  readonly qpsLimit: number;
  readonly dailyLimit: number;
  readonly nowMs?: number;
}

/**
 * 令牌级 QPS（1 秒窗口）与日配额（北京时间日切）：仅 tools/call 计费；
 * Redis 不可用失败关闭（503 RATE_LIMIT_UNAVAILABLE），超限抛 429 附 retryAfterSec。
 */
export async function consumeTokenQuota(input: ConsumeTokenQuotaInput): Promise<void> {
  const nowMs = input.nowMs ?? Date.now();
  const { dateKey, secondsToMidnight } = beijingDayWindow(nowMs);
  const secondBucket = Math.floor(nowMs / 1000);
  const prefix = env.REDIS_KEY_PREFIX;
  const qpsKey = `${prefix}mcp:qps:${input.tokenId}:${secondBucket}`;
  const dayKey = `${prefix}mcp:day:${input.tokenId}:${dateKey}`;

  let qpsCount: number;
  let dayCount: number;
  try {
    const redis = await getReadyRedis();
    const results = await redis
      .multi()
      .incr(qpsKey)
      .expire(qpsKey, 2)
      .incr(dayKey)
      .expire(dayKey, secondsToMidnight + 60)
      .exec();
    const qpsEntry = results?.[0];
    const dayEntry = results?.[2];
    if (!qpsEntry || qpsEntry[0] || !dayEntry || dayEntry[0]) {
      throw qpsEntry?.[0] ?? dayEntry?.[0] ?? new Error('empty multi result');
    }
    qpsCount = Number(qpsEntry[1]);
    dayCount = Number(dayEntry[1]);
  } catch (error) {
    logger.warn({ err: error, tokenId: input.tokenId }, 'MCP 令牌配额 Redis 不可用，失败关闭');
    throw AppError.rateLimitUnavailable();
  }

  if (qpsCount > input.qpsLimit) {
    throw AppError.rateLimited('令牌 QPS 超限，请稍后再试', 1);
  }
  if (dayCount > input.dailyLimit) {
    throw AppError.rateLimited('令牌日配额已耗尽', secondsToMidnight);
  }
}
