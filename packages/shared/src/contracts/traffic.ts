import { z } from 'zod';

/**
 * 服务流量导出契约 v1（生产者 → 消费者）。
 * 生产者（任意站点服务）暴露只读导出端点 `GET /api/internal/traffic?from=&to=`，消费者（如门户后台）定时拉取落库；
 * 两边零运行时依赖，各自持有本契约的 zod 副本，唯一共同物是契约文档。
 * 小时桶与日 UV 都是绝对值，消费者按 (service, hour, kind, route, status, bot) / (service, day, kind, bot) 幂等 upsert。
 */
export const TRAFFIC_CONTRACT_VERSION = 1 as const;

/** 生产者稳定标识（小写字母 / 数字 / - / _），消费者作为数据源的 service 维度 */
export const TRAFFIC_SERVICE_NAME = 'acore-wowdb';

/**
 * 请求类别：page 站点页面 / api REST 接口 / tooltip 悬浮浮窗接口 / embed 第三方嵌入脚本 /
 * mcp MCP 端点 / static 静态资源 / other 其它（含未知路径）。
 * 生产者只发出已知值；契约要求消费者容忍未知 kind，所以出参 schema 用 string 收。
 */
export const TRAFFIC_KINDS = ['page', 'api', 'tooltip', 'embed', 'mcp', 'static', 'other'] as const;
export type TrafficKind = (typeof TRAFFIC_KINDS)[number];

/** 路由域短名通配：`*` = 不区分路由（日 UV 行恒为此值） */
export const TRAFFIC_ROUTE_WILDCARD = '*';

/** 单次导出跨度上限（服务端截断到整点后超过即 422） */
export const TRAFFIC_EXPORT_MAX_SPAN_MS = 7 * 24 * 60 * 60 * 1000;

const nonNegative = z.number().int().min(0);
const routeToken = z.string().min(1).max(32);

export const trafficHourRowSchema = z.object({
  kind: z.string().min(1),
  route: routeToken,
  status: z.number().int().min(1).max(5),
  bot: z.boolean(),
  pv: nonNegative,
});
export type TrafficHourRow = z.infer<typeof trafficHourRowSchema>;

export const trafficHourBucketSchema = z.object({
  /** UTC 整点 ISO */
  hour: z.string().min(1),
  /** true = 该小时仍在计数中（当前小时），数值会继续增长 */
  partial: z.boolean(),
  rows: z.array(trafficHourRowSchema),
});
export type TrafficHourBucket = z.infer<typeof trafficHourBucketSchema>;

export const trafficDayRowSchema = z.object({
  /** UTC 自然日 YYYY-MM-DD */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.string().min(1),
  route: routeToken,
  bot: z.boolean(),
  uv: nonNegative,
});
export type TrafficDayRow = z.infer<typeof trafficDayRowSchema>;

/**
 * 业务口径（客户端 beacon 上报，服务端已剔除爬虫）：面向运营的页面 / 功能 / 搜索词统计。
 * 与上方技术口径（请求级 kind|route）并行增量演进，消费方按需取用；business 为可选段，缺省视为无可展示数据。
 * 小时桶按 UTC 整点切分、日 PV/UV 按北京时间自然日（UTC+8）切分——UV 用 HLL 近似去重（访客 = sha256(北京日|IP)）。
 */
export const trafficBusinessPageSchema = z.object({
  /** 规范化页面路径：详情页保留实体 id（≤128 字符），未知路径归 `/other` */
  page: z.string().min(1).max(128),
  pv: nonNegative,
});
export type TrafficBusinessPage = z.infer<typeof trafficBusinessPageSchema>;

export const trafficBusinessFeatureSchema = z.object({
  /**
   * 业务功能键：实体类型 token（item / npc / item_set / …）+ search / compare / home / other（≤32 字符）。
   * pv = 功能使用次数：页面访问按路由映射到所属功能，另每次搜索执行计入 search（故各功能之和可大于页面 PV）。
   */
  feature: z.string().min(1).max(32),
  pv: nonNegative,
});
export type TrafficBusinessFeature = z.infer<typeof trafficBusinessFeatureSchema>;

export const trafficBusinessTermSchema = z.object({
  /** 原始搜索词（去首尾空白并截断，≤64 字符） */
  term: z.string().min(1).max(64),
  pv: nonNegative,
  /** 其中无结果（总览分组为空）的次数 */
  emptyPv: nonNegative,
});
export type TrafficBusinessTerm = z.infer<typeof trafficBusinessTermSchema>;

export const trafficBusinessHourSchema = z.object({
  /** UTC 整点 ISO */
  hour: z.string().min(1),
  partial: z.boolean(),
  /** 页面访问次数（不含搜索执行，等于 pages 之和） */
  pv: nonNegative,
  pages: z.array(trafficBusinessPageSchema),
  features: z.array(trafficBusinessFeatureSchema),
  terms: z.array(trafficBusinessTermSchema),
});
export type TrafficBusinessHour = z.infer<typeof trafficBusinessHourSchema>;

export const trafficBusinessDaySchema = z.object({
  /** 北京时间自然日 YYYY-MM-DD */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** 当日页面访问次数（页面 beacon） */
  pv: nonNegative,
  /** 当日页面访问去重访客数（HLL 近似，访客 = sha256(北京日|IP)） */
  uv: nonNegative,
});
export type TrafficBusinessDay = z.infer<typeof trafficBusinessDaySchema>;

export const trafficBusinessSchema = z.object({
  /** 只含有数据的小时 */
  hours: z.array(trafficBusinessHourSchema),
  /** 只含区间内有数据的日子 */
  days: z.array(trafficBusinessDaySchema),
});
export type TrafficBusiness = z.infer<typeof trafficBusinessSchema>;

export const trafficExportSchema = z.object({
  version: z.literal(TRAFFIC_CONTRACT_VERSION),
  service: z.string().min(1),
  generatedAt: z.string().min(1),
  range: z.object({ from: z.string().min(1), to: z.string().min(1) }),
  /** 只含有数据的小时 */
  hours: z.array(trafficHourBucketSchema),
  /** 只含区间内有数据的日子 */
  days: z.array(trafficDayRowSchema),
  /** 业务口径（增量字段，旧生产者不输出） */
  business: trafficBusinessSchema.optional(),
});
export type TrafficExport = z.infer<typeof trafficExportSchema>;
