import type { TrafficExport } from '@acore-wowdb/shared';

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
  readonly pv: number;
}

export interface PageCount {
  readonly page: string;
  readonly pv: number;
}

export interface FeatureCount {
  readonly feature: string;
  readonly pv: number;
}

export interface TermCount {
  readonly term: string;
  readonly pv: number;
  readonly emptyPv: number;
}

export interface DayCount {
  /** 北京自然日 YYYY-MM-DD */
  readonly day: string;
  readonly pv: number;
  readonly uv: number;
}

export interface TrafficSummary {
  readonly totalPv: number;
  readonly totalUv: number;
  readonly searchCount: number;
  readonly emptySearchCount: number;
  readonly latestDay: DayCount | null;
  readonly hourly: HourlyPoint[];
  readonly pages: PageCount[];
  readonly features: FeatureCount[];
  readonly terms: TermCount[];
  readonly days: DayCount[];
}

export function formatHourLabel(iso: string): string {
  return `${String(new Date(iso).getHours()).padStart(2, '0')}:00`;
}

/** 把契约业务口径拍平成看板数据：小时序列按区间补零，页面 / 功能 / 搜索词跨小时累加 */
export function summarizeTraffic(payload: TrafficExport): TrafficSummary {
  const business = payload.business ?? { hours: [], days: [] };
  const byHour = new Map<string, { partial: boolean; pv: number }>();
  const pagePv = new Map<string, number>();
  const featurePv = new Map<string, number>();
  const termPv = new Map<string, { pv: number; emptyPv: number }>();
  let totalPv = 0;

  for (const bucket of business.hours) {
    totalPv += bucket.pv;
    byHour.set(bucket.hour, { partial: bucket.partial, pv: bucket.pv });
    for (const page of bucket.pages) {
      pagePv.set(page.page, (pagePv.get(page.page) ?? 0) + page.pv);
    }
    for (const feature of bucket.features) {
      featurePv.set(feature.feature, (featurePv.get(feature.feature) ?? 0) + feature.pv);
    }
    for (const term of bucket.terms) {
      const entry = termPv.get(term.term) ?? { pv: 0, emptyPv: 0 };
      entry.pv += term.pv;
      entry.emptyPv += term.emptyPv;
      termPv.set(term.term, entry);
    }
  }

  const hourly: HourlyPoint[] = [];
  const to = Date.parse(payload.range.to);
  for (let time = Date.parse(payload.range.from); time < to; time += HOUR_MS) {
    const hour = new Date(time).toISOString();
    const point = byHour.get(hour);
    hourly.push({
      hour,
      label: formatHourLabel(hour),
      partial: point?.partial ?? false,
      pv: point?.pv ?? 0,
    });
  }

  const terms: TermCount[] = [...termPv]
    .map(([term, entry]) => ({ term, pv: entry.pv, emptyPv: entry.emptyPv }))
    .sort((a, b) => b.pv - a.pv || b.emptyPv - a.emptyPv || a.term.localeCompare(b.term));
  let searchCount = 0;
  let emptySearchCount = 0;
  for (const term of terms) {
    searchCount += term.pv;
    emptySearchCount += term.emptyPv;
  }

  const days: DayCount[] = [...business.days]
    .map((day) => ({ day: day.day, pv: day.pv, uv: day.uv }))
    .sort((a, b) => a.day.localeCompare(b.day));
  let totalUv = 0;
  for (const day of days) totalUv += day.uv;

  return {
    totalPv,
    totalUv,
    searchCount,
    emptySearchCount,
    latestDay: days[days.length - 1] ?? null,
    hourly,
    pages: [...pagePv]
      .map(([page, pv]) => ({ page, pv }))
      .sort((a, b) => b.pv - a.pv || a.page.localeCompare(b.page)),
    features: [...featurePv]
      .map(([feature, pv]) => ({ feature, pv }))
      .sort((a, b) => b.pv - a.pv || a.feature.localeCompare(b.feature)),
    terms,
    days,
  };
}
