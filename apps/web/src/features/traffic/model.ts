import type { TrafficExport, TrafficHourBucket } from '@acore-wowdb/shared';

import type { TrafficRange } from './api';

export const TRAFFIC_RANGE_OPTIONS = [24, 72, 168] as const;
export type TrafficRangeHours = (typeof TRAFFIC_RANGE_OPTIONS)[number];

const HOUR_MS = 60 * 60 * 1000;

/** 以「下一整点」为右端点：把当前计数中的小时一并纳入，partial 标记由服务端给出 */
export function buildRange(hours: TrafficRangeHours, now = new Date()): TrafficRange {
  const to = Math.ceil(now.getTime() / HOUR_MS) * HOUR_MS;
  return { from: new Date(to - hours * HOUR_MS), to: new Date(to) };
}

export interface HourlyPoint {
  /** UTC 整点 ISO */
  readonly hour: string;
  /** 本地时间 HH:00，供横轴显示 */
  readonly label: string;
  readonly partial: boolean;
  readonly human: number;
  readonly bot: number;
  readonly total: number;
}

export interface KindShare {
  readonly kind: string;
  readonly pv: number;
  readonly share: number;
}

export interface RouteCount {
  readonly kind: string;
  readonly route: string;
  readonly pv: number;
}

export interface StatusCount {
  readonly status: number;
  readonly pv: number;
}

export interface DayCount {
  /** UTC 自然日 */
  readonly day: string;
  readonly human: number;
  readonly bot: number;
}

export interface TrafficSummary {
  readonly totalPv: number;
  readonly humanPv: number;
  readonly botPv: number;
  readonly botShare: number;
  readonly humanUv: number;
  readonly hourly: HourlyPoint[];
  readonly kinds: KindShare[];
  readonly routes: RouteCount[];
  readonly statuses: StatusCount[];
  readonly days: DayCount[];
}

export function formatHourLabel(iso: string): string {
  return `${String(new Date(iso).getHours()).padStart(2, '0')}:00`;
}

function bucketTotals(bucket: TrafficHourBucket): { human: number; bot: number } {
  let human = 0;
  let bot = 0;
  for (const row of bucket.rows) {
    if (row.bot) bot += row.pv;
    else human += row.pv;
  }
  return { human, bot };
}

/** 把契约载荷拍平成看板所需的各组数据；小时序列按区间补零，保证柱状图连续 */
export function summarizeTraffic(payload: TrafficExport): TrafficSummary {
  const byHour = new Map<string, { partial: boolean; human: number; bot: number }>();
  for (const bucket of payload.hours) {
    byHour.set(bucket.hour, { partial: bucket.partial, ...bucketTotals(bucket) });
  }

  const hourly: HourlyPoint[] = [];
  const to = Date.parse(payload.range.to);
  for (let time = Date.parse(payload.range.from); time < to; time += HOUR_MS) {
    const hour = new Date(time).toISOString();
    const point = byHour.get(hour);
    const human = point?.human ?? 0;
    const bot = point?.bot ?? 0;
    hourly.push({
      hour,
      label: formatHourLabel(hour),
      partial: point?.partial ?? false,
      human,
      bot,
      total: human + bot,
    });
  }

  const kindPv = new Map<string, number>();
  const routePv = new Map<string, number>();
  const statusPv = new Map<number, number>();
  let humanPv = 0;
  let botPv = 0;
  for (const bucket of payload.hours) {
    for (const row of bucket.rows) {
      kindPv.set(row.kind, (kindPv.get(row.kind) ?? 0) + row.pv);
      if (row.route !== '*') {
        const key = `${row.kind}|${row.route}`;
        routePv.set(key, (routePv.get(key) ?? 0) + row.pv);
      }
      statusPv.set(row.status, (statusPv.get(row.status) ?? 0) + row.pv);
      if (row.bot) botPv += row.pv;
      else humanPv += row.pv;
    }
  }
  const totalPv = humanPv + botPv;

  const dayMap = new Map<string, { human: number; bot: number }>();
  let humanUv = 0;
  for (const row of payload.days) {
    const entry = dayMap.get(row.day) ?? { human: 0, bot: 0 };
    if (row.bot) entry.bot += row.uv;
    else {
      entry.human += row.uv;
      humanUv += row.uv;
    }
    dayMap.set(row.day, entry);
  }

  return {
    totalPv,
    humanPv,
    botPv,
    botShare: totalPv === 0 ? 0 : botPv / totalPv,
    humanUv,
    hourly,
    kinds: [...kindPv]
      .map(([kind, pv]) => ({ kind, pv, share: totalPv === 0 ? 0 : pv / totalPv }))
      .sort((a, b) => b.pv - a.pv),
    routes: [...routePv]
      .map(([key, pv]) => {
        const [kind, route] = key.split('|');
        return { kind: kind ?? '', route: route ?? '', pv };
      })
      .sort((a, b) => b.pv - a.pv),
    statuses: [...statusPv]
      .map(([status, pv]) => ({ status, pv }))
      .sort((a, b) => a.status - b.status),
    days: [...dayMap]
      .map(([day, entry]) => ({ day, human: entry.human, bot: entry.bot }))
      .sort((a, b) => a.day.localeCompare(b.day)),
  };
}

/** 路由短名的展示形式：home → `/`，其余加前导斜杠，通配保持 `*` */
export function formatRoute(route: string): string {
  if (route === '*') return route;
  if (route === 'home') return '/';
  return `/${route}`;
}
