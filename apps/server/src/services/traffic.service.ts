import { createHash } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

import {
  ENTITY_LIST_SEGMENTS,
  ENTITY_PATH_SEGMENTS,
  ENTITY_TYPES,
  TRAFFIC_EXPORT_MAX_SPAN_MS,
  TRAFFIC_KINDS,
  TRAFFIC_ROUTE_WILDCARD,
  TRAFFIC_SERVICE_NAME,
  type TrafficDayRow,
  type TrafficExport,
  type TrafficHourBucket,
  type TrafficHourRow,
  type TrafficKind,
} from '@acore-wowdb/shared';
import type { Redis } from 'ioredis';

import { getReadyRedis } from '../db/redis.js';
import { redisKey } from '../db/redis-key.js';
import { AppError } from '../errors/app-error.js';
import { logger } from '../middleware/logger.js';
import { extractBearerToken, sha256Hex, sha256HexMatches } from './crypto-helpers.js';
import { getSystemConfig, isSystemConfigDegraded } from './system-config.service.js';
import { exportBusinessTraffic } from './traffic-business.service.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const RETENTION_SEC = (35 * DAY_MS) / 1000;

/** 不属于实体列表 / 详情页的已知站点页面首段（首页 / 装备对比 / 搜索 / 后台） */
const NON_ENTITY_PAGE_ROUTES = ['home', 'compare', 'search', 'admin'] as const;

/**
 * 已知站点页面路由域 = 非实体页 + 全部实体的列表段与详情段（与 App.tsx 路由同源，坐骑详情复用 spell 段自动去重）；
 * 未知路径归 other，避免任意 URL 撑爆小时桶的 field 基数
 */
const PAGE_ROUTES: ReadonlySet<string> = new Set([
  ...NON_ENTITY_PAGE_ROUTES,
  ...ENTITY_TYPES.flatMap((entityType) => [
    ENTITY_LIST_SEGMENTS[entityType],
    ENTITY_PATH_SEGMENTS[entityType],
  ]),
]);

/** 常见爬虫 / 机器客户端 UA 片段；空 UA 一律按爬虫计 */
const BOT_UA_PATTERN =
  /bot|crawl|spider|slurp|curl|wget|python|go-http|okhttp|java\/|scrapy|headless|lighthouse|preview|monitor|fetcher|archiver|validator|facebookexternalhit|whatsapp|telegram|discord|petal|yandex|baidu|sogou|bing|semrush|ahrefs|mj12|dotbot|python-requests|httpclient/i;

/** 自称浏览器的 UA：伪装判定的前提（诚实爬虫 UA 与空 UA 由 isBotUserAgent 另行按爬虫计，不进此判定） */
const BROWSER_UA_PATTERN = /mozilla\/.*(chrome|firefox|safari|edge|edg\/|opr\/)/i;
/** Chromium 系自 76 起所有 HTTP(S) 请求都带 Sec-Fetch-* 头，缺失即为非浏览器客户端 */
const CHROMIUM_UA_PATTERN = /chrome\/|chromium\/|edg\/|opr\//i;

const STATIC_FILE_PATTERN = /\.[a-z0-9]{1,8}$/i;
const ISO_UTC_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|\+00:00)$/;

export interface TrafficClassification {
  readonly kind: TrafficKind;
  readonly route: string;
}

export interface TrafficSample {
  readonly at: Date;
  readonly kind: TrafficKind;
  readonly route: string;
  readonly status: number;
  readonly bot: boolean;
  readonly ip: string;
}

export interface TrafficRange {
  readonly from: Date;
  readonly to: Date;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function hourKeyOf(date: Date): string {
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}${pad2(date.getUTCHours())}`;
}

function dayKeyOf(date: Date): string {
  const hourKey = hourKeyOf(date);
  return `${hourKey.slice(0, 4)}-${hourKey.slice(4, 6)}-${hourKey.slice(6, 8)}`;
}

/** 契约约定的路由域短名：小写字母 / 数字 / - / _，≤32 字符 */
function toRouteToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 32);
}

export function isBotUserAgent(userAgent: string | undefined): boolean {
  if (userAgent === undefined || userAgent.trim() === '') return true;
  return BOT_UA_PATTERN.test(userAgent);
}

/** 伪装判定命中的规则；随 403 返回，便于运维对照客户端实际请求头排查误拦 */
export type DisguisedBrowserReason = 'sec-fetch-mode' | 'accept-language';

export type DisguisedBrowserEvidence = {
  readonly reasons: readonly DisguisedBrowserReason[];
  /** 判定所依据的请求头观测值（函数侧实际收到的，网关可能已改写）；acceptEncoding / accept 仅供对照，不参与判定 */
  readonly observed: {
    readonly acceptEncoding: string;
    readonly secFetchMode: string;
    readonly acceptLanguage: string;
    readonly accept: string;
  };
};

const NO_EVIDENCE: DisguisedBrowserEvidence = {
  reasons: [],
  observed: { acceptEncoding: '', secFetchMode: '', acceptLanguage: '', accept: '' },
};

/**
 * 伪装浏览器判定：UA 自称浏览器但请求头不自洽——Chromium 系 UA 缺 Sec-Fetch-Mode，或任意浏览器 UA 缺 Accept-Language
 * （真实浏览器两者必带；只换 UA 的采集脚本通常都缺）。
 * 不能用 Accept-Encoding 判定：SCF 函数网关会把全部请求的 Accept-Encoding 改写为 identity（staging 实测），
 * Sec-Fetch-Mode / Accept-Language 则原样透传。诚实爬虫 UA 与空 UA 不算伪装——前者要留给搜索引擎，后者多为脚本 / 探活。
 */
export function disguisedBrowserEvidence(
  userAgent: string | undefined,
  headers: IncomingHttpHeaders,
): DisguisedBrowserEvidence {
  const ua = (userAgent ?? '').trim();
  if (!BROWSER_UA_PATTERN.test(ua)) return NO_EVIDENCE;
  const observed = {
    acceptEncoding: headerText(headers['accept-encoding']).toLowerCase(),
    secFetchMode: headerText(headers['sec-fetch-mode']),
    acceptLanguage: headerText(headers['accept-language']),
    accept: headerText(headers['accept']),
  };
  const reasons: DisguisedBrowserReason[] = [];
  if (CHROMIUM_UA_PATTERN.test(ua) && observed.secFetchMode === '') {
    reasons.push('sec-fetch-mode');
  }
  if (observed.acceptLanguage === '') {
    reasons.push('accept-language');
  }
  return { reasons, observed };
}

export function isDisguisedBrowserRequest(
  userAgent: string | undefined,
  headers: IncomingHttpHeaders,
): boolean {
  return disguisedBrowserEvidence(userAgent, headers).reasons.length > 0;
}

/** 请求级爬虫判定：UA 词表 / 空 UA 之外，伪装浏览器的流量同样不得灌进真人 UV */
export function isBotRequest(userAgent: string | undefined, headers: IncomingHttpHeaders): boolean {
  return isBotUserAgent(userAgent) || isDisguisedBrowserRequest(userAgent, headers);
}

function headerText(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? (value[0] ?? '') : (value ?? '')).trim();
}

/** IPv4 映射地址去前缀，保证同一访客在双栈监听下 UV 不翻倍 */
export function normalizeIp(ip: string): string {
  return ip.replace(/^::ffff:/i, '').toLowerCase();
}

/**
 * 按 pathname 归类请求；返回 null 表示不计（探活与导出端点自身）。
 * 顺序：探活 / 内部导出 → mcp → tooltip → api → embed → 带扩展名的静态文件 → 站点页面 → other。
 */
export function classifyRequest(rawPathname: string): TrafficClassification | null {
  // req.path 已不含查询串；这里再剥一次，保证直接调用时也不把 ?x=1 混进路由短名
  const pathname = rawPathname.split('?', 1)[0] ?? rawPathname;
  if (pathname === '/healthz' || pathname.startsWith('/api/internal/')) return null;
  // 业务统计 beacon 自行记录业务口径，不再混进技术请求计数
  if (pathname === '/api/v1/beacon') return null;
  if (pathname === '/api/mcp') return { kind: 'mcp', route: TRAFFIC_ROUTE_WILDCARD };
  const segments = pathname.split('/').filter((segment) => segment.length > 0);
  if (pathname.startsWith('/api/v1/tooltip/')) {
    return { kind: 'tooltip', route: toRouteToken(segments[3] ?? TRAFFIC_ROUTE_WILDCARD) };
  }
  if (pathname.startsWith('/api/v1/')) {
    return { kind: 'api', route: toRouteToken(segments[2] ?? TRAFFIC_ROUTE_WILDCARD) };
  }
  if (pathname.startsWith('/api/')) {
    return { kind: 'api', route: TRAFFIC_ROUTE_WILDCARD };
  }
  if (pathname.startsWith('/embed/')) {
    return { kind: 'embed', route: TRAFFIC_ROUTE_WILDCARD };
  }
  const lastSegment = segments[segments.length - 1] ?? '';
  const extension = STATIC_FILE_PATTERN.exec(lastSegment)?.[0].slice(1);
  if (extension !== undefined) return { kind: 'static', route: toRouteToken(extension) };
  if (segments.length === 0) return { kind: 'page', route: 'home' };
  const first = toRouteToken(segments[0] ?? '');
  return PAGE_ROUTES.has(first)
    ? { kind: 'page', route: first }
    : { kind: 'other', route: TRAFFIC_ROUTE_WILDCARD };
}

function statusClassOf(status: number): number {
  return Math.min(5, Math.max(1, Math.floor(status / 100)));
}

function hourField(sample: TrafficSample): string {
  return `${sample.kind}|${sample.route}|${statusClassOf(sample.status)}|${sample.bot ? 1 : 0}`;
}

function hourRedisKey(hourKey: string): string {
  return redisKey(`traffic:h:${hourKey}`);
}

function uvRedisKey(dayKey: string, kind: string, bot: boolean): string {
  return redisKey(`traffic:uv:${dayKey}:${kind}:${bot ? 1 : 0}`);
}

let lastFailureLogAt = 0;

/**
 * 请求计数（响应结束后 fire-and-forget）：小时桶 HINCRBY + 日 UV PFADD（访客 = 日盐 + IP 的 SHA-256，不存原始 IP）。
 * Redis 不可用只记一条限频告警，绝不影响请求；SCF 多实例共享计数全靠 Redis。
 */
export async function recordTraffic(sample: TrafficSample): Promise<void> {
  try {
    const redis = await getReadyRedis();
    const hourKey = hourKeyOf(sample.at);
    const dayKey = dayKeyOf(sample.at);
    const uvKey = uvRedisKey(dayKey, sample.kind, sample.bot);
    const visitor = createHash('sha256').update(`${dayKey}|${sample.ip}`).digest('base64');
    await redis
      .pipeline()
      .hincrby(hourRedisKey(hourKey), hourField(sample), 1)
      .pfadd(uvKey, visitor)
      .expire(hourRedisKey(hourKey), RETENTION_SEC)
      .expire(uvKey, RETENTION_SEC)
      .exec();
  } catch (error) {
    const now = Date.now();
    if (now - lastFailureLogAt > 60_000) {
      lastFailureLogAt = now;
      logger.warn({ err: error }, '流量计数 Redis 不可用，本条丢弃');
    }
  }
}

/** unavailable = 冷实例读库失败、配置只是环境变量回落（不能据此判定「已关闭」），端点回 503 让消费者按 5xx 重试 */
export type TrafficExportAuth = 'disabled' | 'unavailable' | 'unauthorized' | 'ok';

/** Bearer 恒定时间比对：求 SHA-256 后与库中哈希比对；配置哈希为空 = 功能关闭（配置降级时除外） */
export async function authorizeTrafficExport(
  authorization: string | undefined,
): Promise<TrafficExportAuth> {
  const { trafficExportTokenHash } = await getSystemConfig();
  if (trafficExportTokenHash === '') {
    return isSystemConfigDegraded() ? 'unavailable' : 'disabled';
  }
  const presented = extractBearerToken(authorization, { caseInsensitive: false });
  if (presented === undefined) return 'unauthorized';
  return sha256HexMatches(trafficExportTokenHash, sha256Hex(presented)) ? 'ok' : 'unauthorized';
}

export function parseIsoUtc(value: string): Date | null {
  if (!ISO_UTC_PATTERN.test(value)) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time);
}

function floorHour(date: Date): Date {
  return new Date(Math.floor(date.getTime() / HOUR_MS) * HOUR_MS);
}

/**
 * 采用区间 = [floor(from), floor(to)) 的整点小时桶；缺省最近 24 个完整小时。
 * 非法时间 → 400；截断后跨度超过 7 天 → 422（契约 v1）。
 */
export function resolveTrafficRange(rawFrom: unknown, rawTo: unknown, now: Date): TrafficRange {
  const from =
    rawFrom === undefined ? new Date(now.getTime() - DAY_MS) : parseTrafficParam('from', rawFrom);
  const to = rawTo === undefined ? now : parseTrafficParam('to', rawTo);
  const range = { from: floorHour(from), to: floorHour(to) };
  if (range.to.getTime() <= range.from.getTime()) {
    throw AppError.badRequest('to 必须晚于 from，且区间至少覆盖一个整点小时');
  }
  if (range.to.getTime() - range.from.getTime() > TRAFFIC_EXPORT_MAX_SPAN_MS) {
    throw AppError.unprocessableEntity('单次查询跨度不能超过 7 天');
  }
  return range;
}

function parseTrafficParam(name: string, raw: unknown): Date {
  if (typeof raw !== 'string') {
    throw AppError.badRequest(`${name} 必须是 ISO-8601 UTC 时间字符串`);
  }
  const parsed = parseIsoUtc(raw);
  if (parsed === null) {
    throw AppError.badRequest(`${name} 必须是 ISO-8601 UTC 时间字符串（如 2026-12-18T02:00:00Z）`);
  }
  return parsed;
}

function parseHourField(field: string, pv: number): TrafficHourRow | null {
  const [kind, route, status, bot] = field.split('|');
  if (kind === undefined || route === undefined || status === undefined || bot === undefined) {
    return null;
  }
  return { kind, route, status: Number(status), bot: bot === '1', pv };
}

/** 读 Redis 组装契约 v1 载荷：小时桶 HGETALL、日 UV 按 kind × bot 枚举 PFCOUNT，各一次 pipeline 往返 */
export async function exportTraffic(range: TrafficRange, now = new Date()): Promise<TrafficExport> {
  let redis: Redis;
  try {
    redis = await getReadyRedis();
  } catch (error) {
    logger.warn({ err: error }, '流量导出 Redis 不可用');
    throw AppError.serviceUnavailable('流量统计服务暂不可用，请稍后再试');
  }

  const hourDates: Date[] = [];
  for (let time = range.from.getTime(); time < range.to.getTime(); time += HOUR_MS) {
    hourDates.push(new Date(time));
  }
  const hourKeys = hourDates.map(hourKeyOf);

  const dayKeys: string[] = [];
  for (
    let time = Math.floor(range.from.getTime() / DAY_MS) * DAY_MS;
    time < range.to.getTime();
    time += DAY_MS
  ) {
    dayKeys.push(dayKeyOf(new Date(time)));
  }

  const uvTargets = dayKeys.flatMap((dayKey) =>
    TRAFFIC_KINDS.flatMap((kind) => [
      { dayKey, kind, bot: false, key: uvRedisKey(dayKey, kind, false) },
      { dayKey, kind, bot: true, key: uvRedisKey(dayKey, kind, true) },
    ]),
  );

  const hourPipeline = redis.pipeline();
  for (const key of hourKeys) hourPipeline.hgetall(hourRedisKey(key));
  const hourResults = (await hourPipeline.exec()) ?? [];

  const uvPipeline = redis.pipeline();
  for (const target of uvTargets) uvPipeline.pfcount(target.key);
  const uvResults = (await uvPipeline.exec()) ?? [];

  const currentHourKey = hourKeyOf(now);
  const hours: TrafficHourBucket[] = [];
  hourResults.forEach((result, index) => {
    const hourKey = hourKeys[index];
    const hourDate = hourDates[index];
    if (result === undefined || hourKey === undefined || hourDate === undefined) return;
    const [error, hash] = result;
    const rows: TrafficHourRow[] = [];
    if (error === null && hash !== null && typeof hash === 'object') {
      for (const [field, rawPv] of Object.entries(hash)) {
        const pv = Number(rawPv);
        const row = parseHourField(field, pv);
        if (row !== null && pv > 0) rows.push(row);
      }
    }
    if (rows.length === 0) return;
    rows.sort(
      (a, b) => b.pv - a.pv || a.kind.localeCompare(b.kind) || a.route.localeCompare(b.route),
    );
    hours.push({ hour: hourDate.toISOString(), partial: hourKey === currentHourKey, rows });
  });

  const days: TrafficDayRow[] = [];
  uvTargets.forEach((target, index) => {
    const result = uvResults[index];
    if (result === undefined || result[0] !== null) return;
    const uv = Number(result[1]);
    if (!Number.isFinite(uv) || uv <= 0) return;
    days.push({
      day: target.dayKey,
      kind: target.kind,
      route: TRAFFIC_ROUTE_WILDCARD,
      bot: target.bot,
      uv,
    });
  });

  const business = await exportBusinessTraffic(redis, range.from, range.to, now);

  return {
    version: 1,
    service: TRAFFIC_SERVICE_NAME,
    generatedAt: now.toISOString(),
    range: { from: range.from.toISOString(), to: range.to.toISOString() },
    hours,
    days,
    business,
  };
}
