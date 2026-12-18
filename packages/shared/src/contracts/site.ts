import { z } from 'zod';

const nonNegative = z.number().int().min(0);

/** 站点元信息里的数据统计：各分区行数取自最近一次全量同步的 stats_json，没有可用同步行时为 null */
export const siteStatsSchema = z.object({
  items: nonNegative.nullable(),
  npcs: nonNegative.nullable(),
  zones: nonNegative.nullable(),
  objects: nonNegative.nullable(),
  quests: nonNegative.nullable(),
  spells: nonNegative.nullable(),
  mounts: nonNegative.nullable(),
  itemSets: nonNegative.nullable(),
  achievements: nonNegative.nullable(),
  factions: nonNegative.nullable(),
  skills: nonNegative.nullable(),
  events: nonNegative.nullable(),
  titles: nonNegative.nullable(),
  currencies: nonNegative.nullable(),
});
export type SiteStats = z.infer<typeof siteStatsSchema>;

/**
 * GET /site 出参：构建三元组来自进程 env（每次请求现取，不进缓存），
 * dataUpdatedAt / dataVersion / stats 来自本环境最近一次非 limited 的 succeeded 同步记录。
 */
export const siteMetaSchema = z.object({
  version: z.string().min(1),
  buildSha: z.string(),
  buildTime: z.string(),
  dataUpdatedAt: z.string().nullable(),
  dataVersion: z.string().nullable(),
  stats: siteStatsSchema,
});
export type SiteMeta = z.infer<typeof siteMetaSchema>;

/** 同步目标环境：与 wowdb_sys_sync_runs.target_env 的 ENUM 取值一致（只有 staging / production，无 development） */
export const SYNC_TARGET_ENVS = ['staging', 'production'] as const;
export type SyncTargetEnv = (typeof SYNC_TARGET_ENVS)[number];

/** APP_ENV → 同步目标环境：本地 development 归入 staging；sync 的 --target 缺省值与 server 站点元信息查询共用同一口径 */
export function resolveSyncTargetEnv(appEnv: string): SyncTargetEnv {
  return appEnv === 'production' ? 'production' : 'staging';
}
