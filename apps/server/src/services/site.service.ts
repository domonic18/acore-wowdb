import { siteMetaSchema, type SiteMeta, type SiteStats } from '@acore-wowdb/shared';

import { env } from '../config/env.js';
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

function pickCount(stats: Record<string, unknown>, key: string): number | null {
  const value = stats[key];
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

/**
 * stats_json 没有实体维度：各管道各写一行（items 行含 items，npcs 行含 creatures，zones / objects / quests 行含同名键，
 * spells 行含 spells / mounts，dict 行含 item_sets / achievements / factions / skill_lines / events / titles / currencies），
 * 按时间倒序各取最近一行；limited=true 是限量冒烟，不能当全量数据展示。
 * sounds 行含 sounds / creature_sounds / spell_sounds / item_sounds，站点只展示 sounds 总数。
 */
export function mergeSiteData(rows: readonly SiteSyncRunRow[]): SiteData | null {
  let dataUpdatedAt: string | null = null;
  let dataVersion = '';
  let items: number | null = null;
  let npcs: number | null = null;
  let zones: number | null = null;
  let objects: number | null = null;
  let quests: number | null = null;
  let spells: number | null = null;
  let mounts: number | null = null;
  let itemSets: number | null = null;
  let achievements: number | null = null;
  let factions: number | null = null;
  let skills: number | null = null;
  let events: number | null = null;
  let titles: number | null = null;
  let currencies: number | null = null;
  let sounds: number | null = null;

  for (const row of rows) {
    if (row.stats.limited === true) continue;
    if (dataUpdatedAt === null) {
      dataUpdatedAt = row.finishedAt.toISOString();
      dataVersion = row.syncVersion;
    }
    if (items === null) items = pickCount(row.stats, 'items');
    if (npcs === null) npcs = pickCount(row.stats, 'creatures');
    if (zones === null) zones = pickCount(row.stats, 'zones');
    if (objects === null) objects = pickCount(row.stats, 'objects');
    if (quests === null) quests = pickCount(row.stats, 'quests');
    if (spells === null) spells = pickCount(row.stats, 'spells');
    if (mounts === null) mounts = pickCount(row.stats, 'mounts');
    if (itemSets === null) itemSets = pickCount(row.stats, 'item_sets');
    if (achievements === null) achievements = pickCount(row.stats, 'achievements');
    if (factions === null) factions = pickCount(row.stats, 'factions');
    if (skills === null) skills = pickCount(row.stats, 'skill_lines');
    if (events === null) events = pickCount(row.stats, 'events');
    if (titles === null) titles = pickCount(row.stats, 'titles');
    if (currencies === null) currencies = pickCount(row.stats, 'currencies');
    if (sounds === null) sounds = pickCount(row.stats, 'sounds');
    if (
      items !== null &&
      npcs !== null &&
      zones !== null &&
      objects !== null &&
      quests !== null &&
      spells !== null &&
      mounts !== null &&
      itemSets !== null &&
      achievements !== null &&
      factions !== null &&
      skills !== null &&
      events !== null &&
      titles !== null &&
      currencies !== null &&
      sounds !== null
    ) {
      break;
    }
  }

  if (dataUpdatedAt === null) return null;
  return {
    dataUpdatedAt,
    dataVersion,
    stats: {
      items,
      npcs,
      zones,
      objects,
      quests,
      spells,
      mounts,
      itemSets,
      achievements,
      factions,
      skills,
      events,
      titles,
      currencies,
      sounds,
    },
  };
}

const EMPTY_STATS: SiteStats = {
  items: null,
  npcs: null,
  zones: null,
  objects: null,
  quests: null,
  spells: null,
  mounts: null,
  itemSets: null,
  achievements: null,
  factions: null,
  skills: null,
  events: null,
  titles: null,
  currencies: null,
  sounds: null,
};

/** 与同步器 resolveTargetEnv 同口径：development 归入 staging（target_env ENUM 无 development） */
function resolveTargetEnv(): SyncTargetEnv {
  return env.APP_ENV === 'production' ? 'production' : 'staging';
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
