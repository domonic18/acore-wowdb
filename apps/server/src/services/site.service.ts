import {
  resolveSyncTargetEnv,
  siteMetaSchema,
  SITE_STAT_SOURCES,
  syncRunStatsSchema,
  type SiteMeta,
  type SiteStats,
} from '@acore-wowdb/shared';

import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';
import { logger } from '../middleware/logger.js';
import type { SiteSyncRunRow, SyncTargetEnv } from '../repositories/site.repo.js';
import * as siteRepo from '../repositories/site.repo.js';
import { getOrSetCached } from './cache.service.js';

export interface SiteData {
  readonly dataUpdatedAt: string;
  readonly dataVersion: string;
  readonly stats: SiteStats;
}

const SITE_DATA_CACHE_SEGMENT = 'site:meta';
const SITE_DATA_TTL_SEC = 600;

/**
 * stats_json 没有实体维度：各管道各写一行（items 行含 items，npcs 行含 creatures，zones / objects / quests 行含同名键，
 * spells 行含 spells / mounts，dict 行含 item_sets / achievements / factions / skill_lines / events / titles / currencies），
 * 按时间倒序各取最近一行；limited=true 是限量冒烟，不能当全量数据展示。
 */
export function mergeSiteData(rows: readonly SiteSyncRunRow[]): SiteData | null {
  let dataUpdatedAt: string | null = null;
  let dataVersion = '';
  const counts = new Map<keyof SiteStats, number>();

  for (const row of rows) {
    if (row.stats.limited === true) continue;
    if (dataUpdatedAt === null) {
      dataUpdatedAt = row.finishedAt.toISOString();
      dataVersion = row.syncVersion;
    }
    // 读后按跨进程契约校验：整行非法时按空行处理（该行计数全 null，不报错）
    const parsed = syncRunStatsSchema.safeParse(row.stats);
    if (parsed.success) {
      for (const [siteKey, jsonKey] of SITE_STAT_SOURCES) {
        if (counts.has(siteKey)) continue;
        const value = parsed.data[jsonKey];
        if (value !== undefined) counts.set(siteKey, value);
      }
    }
    if (counts.size === SITE_STAT_SOURCES.length) break;
  }

  if (dataUpdatedAt === null) return null;
  return {
    dataUpdatedAt,
    dataVersion,
    stats: Object.fromEntries(
      SITE_STAT_SOURCES.map(([siteKey]) => [siteKey, counts.get(siteKey) ?? null]),
    ) as SiteStats,
  };
}

const EMPTY_STATS = Object.fromEntries(
  SITE_STAT_SOURCES.map(([siteKey]) => [siteKey, null]),
) as SiteStats;

/** 与同步器共用 shared 的推导口径：development 归入 staging（target_env ENUM 无 development） */
function resolveTargetEnv(): SyncTargetEnv {
  return resolveSyncTargetEnv(env.APP_ENV);
}

async function loadSiteData(): Promise<SiteData | null> {
  try {
    return mergeSiteData(await siteRepo.findRecentSucceededRuns(resolveTargetEnv()));
  } catch (error) {
    logger.warn({ err: error }, '读取同步记录失败，站点数据元信息降级为空');
    return null;
  }
}

export async function getSiteMeta(): Promise<SiteMeta> {
  // 只缓存数据侧：Redis 缓存跨部署存活，缓存 buildSha 会让新部署后的页脚在 TTL 内显示旧提交
  const data = await getOrSetCached<SiteData>(
    SITE_DATA_CACHE_SEGMENT,
    loadSiteData,
    SITE_DATA_TTL_SEC,
  );
  return siteMetaSchema.parse({
    version: env.APP_VERSION,
    buildSha: env.BUILD_SHA,
    buildTime: env.BUILD_TIME,
    dataUpdatedAt: data?.dataUpdatedAt ?? null,
    dataVersion: data?.dataVersion ?? null,
    stats: data?.stats ?? EMPTY_STATS,
  });
}

export interface SyncStatusData {
  readonly syncVersion: string;
  readonly finishedAt: string;
  readonly startedAt: string;
  readonly durationMs: number | null;
  readonly sourceWorldAnchor: string;
  readonly dbcFingerprint: string;
  readonly stats: SiteStats;
}

const SYNC_STATUS_CACHE_SEGMENT = 'site:sync-status';
const SYNC_STATUS_TTL_SEC = 300;

/** MCP get_sync_status：最新成功同步的版本 / 时间 / 锚点 + 各实体计数（口径与站点元信息一致） */
export async function getSyncStatus(): Promise<SyncStatusData> {
  const cached = await getOrSetCached<SyncStatusData>(
    SYNC_STATUS_CACHE_SEGMENT,
    async () => {
      try {
        const targetEnv = resolveTargetEnv();
        const [latest, recent] = await Promise.all([
          siteRepo.findLatestSucceededRun(targetEnv),
          siteRepo.findRecentSucceededRuns(targetEnv),
        ]);
        if (!latest) return null;
        const merged = mergeSiteData(recent);
        return {
          syncVersion: latest.syncVersion,
          finishedAt: latest.finishedAt.toISOString(),
          startedAt: latest.startedAt.toISOString(),
          durationMs: latest.durationMs,
          sourceWorldAnchor: latest.sourceWorldAnchor,
          dbcFingerprint: latest.dbcFingerprint,
          stats: merged?.stats ?? EMPTY_STATS,
        };
      } catch (error) {
        logger.warn({ err: error }, '读取 MCP 同步状态失败');
        return null;
      }
    },
    SYNC_STATUS_TTL_SEC,
  );
  if (!cached) {
    throw AppError.notFound('暂无同步记录');
  }
  return cached;
}
