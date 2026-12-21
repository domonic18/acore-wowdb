import { createHash } from 'node:crypto';

import {
  ENTITY_LIST_SEGMENTS,
  ENTITY_PATH_SEGMENTS,
  ENTITY_TYPES,
  POSITIVE_ID_PATTERN,
  type EntityType,
  type TrafficBusiness,
  type TrafficBusinessDay,
  type TrafficBusinessFeature,
  type TrafficBusinessHour,
  type TrafficBusinessPage,
  type TrafficBusinessTerm,
} from '@acore-wowdb/shared';
import type { Redis } from 'ioredis';

import { getReadyRedis } from '../db/redis.js';
import { redisKey } from '../db/redis-key.js';
import { logger } from '../middleware/logger.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const RETENTION_SEC = (35 * DAY_MS) / 1000;
/** 业务日口径按运营时区（北京时间 UTC+8）切日，与技术口径的 UTC 自然日分开 */
const BEIJING_OFFSET_MS = 8 * HOUR_MS;

const OTHER_PAGE = '/other';
const OTHER_TERM = '__other__';
const MAX_PAGE_PATH_LENGTH = 128;
const MAX_SEARCH_TERM_LENGTH = 40;
/** 单个小时的去重基数上限：新增字段超限后并入兜底桶，防止任意 URL / 搜索词撑爆 Redis 哈希 */
const PAGE_CARDINALITY_CAP = 1000;
const TERM_CARDINALITY_CAP = 1000;

const SINGLE_PAGE_FEATURES: Readonly<Record<string, string>> = {
  compare: 'compare',
  search: 'search',
};

/** 路由段 → 实体类型（首个命中者优先：坐骑详情复用 spell 段，详情页功能按 spell 计） */
function buildSegmentMap(
  segments: Readonly<Record<EntityType, string>>,
): ReadonlyMap<string, EntityType> {
  const map = new Map<string, EntityType>();
  for (const entityType of ENTITY_TYPES) {
    const segment = segments[entityType];
    if (!map.has(segment)) map.set(segment, entityType);
  }
  return map;
}

const DETAIL_SEGMENT_TYPES = buildSegmentMap(ENTITY_PATH_SEGMENTS);
const LIST_SEGMENT_TYPES = buildSegmentMap(ENTITY_LIST_SEGMENTS);

export interface NormalizedBeaconPage {
  readonly page: string;
  readonly feature: string;
}

/**
 * 规范化页面路径并映射业务功能：详情页保留实体 id（/item/19019）、列表页保留列表段（/items），
 * 其余未知路径统一归 /other + other，保证小时桶基数可控；查询串与片段一律忽略。
 */
export function normalizeBeaconPage(rawPath: string): NormalizedBeaconPage {
  const pathname = (rawPath.split('#', 1)[0] ?? '').split('?', 1)[0] ?? '';
  const segments = pathname
    .toLowerCase()
    .split('/')
    .filter((segment) => segment.length > 0);
  if (segments.length === 0) return { page: '/', feature: 'home' };
  const first = segments[0] ?? '';
  if (segments.length === 1) {
    const specialFeature = SINGLE_PAGE_FEATURES[first];
    if (specialFeature !== undefined) return { page: `/${first}`, feature: specialFeature };
    const listType = LIST_SEGMENT_TYPES.get(first);
    if (listType !== undefined) return { page: `/${first}`, feature: listType };
    return { page: OTHER_PAGE, feature: 'other' };
  }
  if (segments.length === 2) {
    const detailType = DETAIL_SEGMENT_TYPES.get(first);
    const id = segments[1] ?? '';
    if (detailType !== undefined && POSITIVE_ID_PATTERN.test(id) && id.length <= 10) {
      return {
        page: `/${first}/${id}`.slice(0, MAX_PAGE_PATH_LENGTH),
        feature: detailType,
      };
    }
  }
  return { page: OTHER_PAGE, feature: 'other' };
}

/** 搜索词保留原始文本（不转小写），只去控制字符、折叠空白并截断到 40 个字符 */
export function normalizeSearchTerm(raw: string): string | null {
  let spaced = '';
  for (const char of raw) {
    const code = char.codePointAt(0) ?? 0;
    spaced += code <= 0x1f || (code >= 0x7f && code <= 0x9f) ? ' ' : char;
  }
  const cleaned = spaced.replace(/\s+/g, ' ').trim();
  if (cleaned === '') return null;
  const codePoints = Array.from(cleaned);
  return (
    codePoints.length > MAX_SEARCH_TERM_LENGTH
      ? codePoints.slice(0, MAX_SEARCH_TERM_LENGTH)
      : codePoints
  )
    .join('')
    .trim();
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function hourKeyOf(date: Date): string {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}${pad2(date.getUTCHours())}`;
}

/** 北京时间自然日 YYYY-MM-DD */
export function beijingDayKeyOf(date: Date): string {
  const shifted = new Date(date.getTime() + BEIJING_OFFSET_MS);
  return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`;
}

function businessKey(suffix: string): string {
  return redisKey(`traffic:biz:${suffix}`);
}

function pagesKey(hourKey: string): string {
  return businessKey(`pages:${hourKey}`);
}
function featuresKey(hourKey: string): string {
  return businessKey(`features:${hourKey}`);
}
function termsKey(hourKey: string): string {
  return businessKey(`terms:${hourKey}`);
}
function termsEmptyKey(hourKey: string): string {
  return businessKey(`terms-empty:${hourKey}`);
}
function dailyPvKey(day: string): string {
  return businessKey(`pv:${day}`);
}
function dailyUvKey(day: string): string {
  return businessKey(`uv:${day}`);
}

/** 字段基数达到上限后新字段并入兜底桶（Lua 原子执行，多实例并发也不会突破上限） */
const CAPPED_HINCRBY_SCRIPT = `
local target = ARGV[1]
if redis.call('HEXISTS', KEYS[1], target) == 0 and redis.call('HLEN', KEYS[1]) >= tonumber(ARGV[2]) then
  target = ARGV[3]
end
return redis.call('HINCRBY', KEYS[1], target, 1)
`;

/** 搜索词 PV 与无结果次数成对写入：超过基数上限的词并入兜底词（empty 标记为 1 时同步累加空结果哈希） */
const TERM_HINCRBY_SCRIPT = `
local target = ARGV[1]
if redis.call('HEXISTS', KEYS[1], target) == 0 and redis.call('HLEN', KEYS[1]) >= tonumber(ARGV[3]) then
  target = ARGV[4]
end
redis.call('HINCRBY', KEYS[1], target, 1)
if ARGV[2] == '1' then
  redis.call('HINCRBY', KEYS[2], target, 1)
end
return 1
`;

export type BusinessBeaconEvent =
  | { readonly type: 'page'; readonly path: string; readonly at: Date; readonly ip: string }
  | {
      readonly type: 'search';
      readonly term: string;
      readonly empty: boolean;
      readonly at: Date;
      readonly ip: string;
    };

let lastFailureLogAt = 0;

/**
 * 业务统计写入（已剔除爬虫，由 beacon 路由调用）：
 * 页面事件 → 小时页面哈希 + 功能哈希 + 北京日 PV / UV（访客 = sha256(北京日|IP)，不存原始 IP）；
 * 搜索事件 → 小时搜索词哈希（PV + 无结果次数）+ search 功能计数。失败只记限频告警绝不抛错。
 */
export async function recordBusinessEvent(event: BusinessBeaconEvent): Promise<void> {
  try {
    const redis = await getReadyRedis();
    const hourKey = hourKeyOf(event.at);
    const day = beijingDayKeyOf(event.at);
    if (event.type === 'page') {
      const { page, feature } = normalizeBeaconPage(event.path);
      const viewerKey = dailyUvKey(day);
      const visitor = createHash('sha256').update(`${day}|${event.ip}`).digest('base64');
      await redis
        .pipeline()
        .eval(
          CAPPED_HINCRBY_SCRIPT,
          1,
          pagesKey(hourKey),
          page,
          String(PAGE_CARDINALITY_CAP),
          OTHER_PAGE,
        )
        .hincrby(featuresKey(hourKey), feature, 1)
        .incr(dailyPvKey(day))
        .pfadd(viewerKey, visitor)
        .expire(pagesKey(hourKey), RETENTION_SEC)
        .expire(featuresKey(hourKey), RETENTION_SEC)
        .expire(dailyPvKey(day), RETENTION_SEC)
        .expire(viewerKey, RETENTION_SEC)
        .exec();
      return;
    }
    const term = normalizeSearchTerm(event.term);
    if (term === null) return;
    await redis
      .pipeline()
      .eval(
        TERM_HINCRBY_SCRIPT,
        2,
        termsKey(hourKey),
        termsEmptyKey(hourKey),
        term,
        event.empty ? '1' : '0',
        String(TERM_CARDINALITY_CAP),
        OTHER_TERM,
      )
      .hincrby(featuresKey(hourKey), 'search', 1)
      .expire(termsKey(hourKey), RETENTION_SEC)
      .expire(termsEmptyKey(hourKey), RETENTION_SEC)
      .expire(featuresKey(hourKey), RETENTION_SEC)
      .exec();
  } catch (error) {
    const now = Date.now();
    if (now - lastFailureLogAt > 60_000) {
      lastFailureLogAt = now;
      logger.warn({ err: error }, '业务统计 Redis 不可用，本条丢弃');
    }
  }
}

type PipelineEntry = readonly [Error | null, unknown];

function hashEntry(entries: readonly PipelineEntry[], index: number): Record<string, unknown> {
  const entry = entries[index];
  if (entry === undefined || entry[0] !== null) return {};
  const value = entry[1];
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function toPvMap(hash: Record<string, unknown>): Map<string, number> {
  const map = new Map<string, number>();
  for (const [key, raw] of Object.entries(hash)) {
    const pv = Number(raw);
    if (Number.isFinite(pv) && pv > 0) map.set(key, pv);
  }
  return map;
}

function readNumeric(entries: readonly PipelineEntry[], index: number): number {
  const entry = entries[index];
  if (entry === undefined || entry[0] !== null) return 0;
  const value = Number(entry[1]);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** 读业务口径：小时桶（页面 / 功能 / 搜索词）与覆盖到的北京自然日整日 PV / UV，各一次 pipeline 往返 */
export async function exportBusinessTraffic(
  redis: Redis,
  from: Date,
  to: Date,
  now: Date,
): Promise<TrafficBusiness> {
  const hourDates: Date[] = [];
  for (let time = from.getTime(); time < to.getTime(); time += HOUR_MS) {
    hourDates.push(new Date(time));
  }
  const currentHourKey = hourKeyOf(now);
  const dayKeys = [...new Set(hourDates.map(beijingDayKeyOf))].sort();

  const hourPipeline = redis.pipeline();
  for (const date of hourDates) {
    const key = hourKeyOf(date);
    hourPipeline.hgetall(pagesKey(key));
    hourPipeline.hgetall(featuresKey(key));
    hourPipeline.hgetall(termsKey(key));
    hourPipeline.hgetall(termsEmptyKey(key));
  }
  const hourResults: readonly PipelineEntry[] = (await hourPipeline.exec()) ?? [];

  const hours: TrafficBusinessHour[] = [];
  hourDates.forEach((date, index) => {
    const base = index * 4;
    const pagesMap = toPvMap(hashEntry(hourResults, base));
    const featuresMap = toPvMap(hashEntry(hourResults, base + 1));
    const termsMap = toPvMap(hashEntry(hourResults, base + 2));
    const emptyMap = toPvMap(hashEntry(hourResults, base + 3));
    if (pagesMap.size === 0 && featuresMap.size === 0 && termsMap.size === 0) return;

    const pages: TrafficBusinessPage[] = [...pagesMap]
      .map(([page, pv]) => ({ page, pv }))
      .sort((a, b) => b.pv - a.pv || a.page.localeCompare(b.page));
    const features: TrafficBusinessFeature[] = [...featuresMap]
      .map(([feature, pv]) => ({ feature, pv }))
      .sort((a, b) => b.pv - a.pv || a.feature.localeCompare(b.feature));
    const terms: TrafficBusinessTerm[] = [...termsMap]
      .map(([term, pv]) => ({ term, pv, emptyPv: emptyMap.get(term) ?? 0 }))
      .sort((a, b) => b.pv - a.pv || a.term.localeCompare(b.term));
    let pv = 0;
    for (const value of pagesMap.values()) pv += value;

    hours.push({
      hour: date.toISOString(),
      partial: hourKeyOf(date) === currentHourKey,
      pv,
      pages,
      features,
      terms,
    });
  });

  const dayPipeline = redis.pipeline();
  for (const day of dayKeys) {
    dayPipeline.get(dailyPvKey(day));
    dayPipeline.pfcount(dailyUvKey(day));
  }
  const dayResults: readonly PipelineEntry[] = (await dayPipeline.exec()) ?? [];

  const days: TrafficBusinessDay[] = [];
  dayKeys.forEach((day, index) => {
    const pv = readNumeric(dayResults, index * 2);
    const uv = readNumeric(dayResults, index * 2 + 1);
    if (pv > 0 || uv > 0) days.push({ day, pv, uv });
  });

  return { hours, days };
}
