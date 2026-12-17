import type {
  PaginatedResult,
  PaginationQuery,
  ZoneCreature,
  ZoneDetail,
  ZoneListQuery,
  ZoneObject,
  ZoneSummary,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as zoneRepo from '../repositories/zone.repo.js';
import { getOrSetCached } from './cache.service.js';

export async function listZones(query: ZoneListQuery): Promise<PaginatedResult<ZoneSummary>> {
  return zoneRepo.listZones(query);
}

export async function getZoneDetail(id: number): Promise<ZoneDetail> {
  const zone = await getOrSetCached(`zone:${id}`, () => zoneRepo.findZoneById(id));
  if (!zone) {
    throw AppError.notFound(`区域 ${id} 不存在`);
  }
  return zone;
}

/** 该区域的生物：连同最多 3 层子区域的刷新点一起统计 */
export async function getZoneCreatures(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<ZoneCreature>> {
  await getZoneDetail(id);
  const zoneIds = await getZoneDescendantIds(id);
  const creatures = await getOrSetCached(
    `zone:${id}:creatures:${pagination.page}:${pagination.pageSize}`,
    () => zoneRepo.findZoneCreatures(zoneIds, pagination),
  );
  return creatures ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}

export async function getZoneObjects(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<ZoneObject>> {
  await getZoneDetail(id);
  const zoneIds = await getZoneDescendantIds(id);
  const objects = await getOrSetCached(
    `zone:${id}:objects:${pagination.page}:${pagination.pageSize}`,
    () => zoneRepo.findZoneObjects(zoneIds, pagination),
  );
  return objects ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}

async function getZoneDescendantIds(id: number): Promise<number[]> {
  const ids = await getOrSetCached(`zone:${id}:descendants`, () =>
    zoneRepo.findZoneWithDescendantIds(id),
  );
  return ids ?? [id];
}

/** MCP get_zone(mapId)：解析主区域 ID，找不到抛 NOT_FOUND */
export async function getZoneIdByMapId(mapId: number): Promise<number> {
  const hit = await getOrSetCached(`zone:map:${mapId}`, async () => {
    const id = await zoneRepo.findMainZoneIdByMapId(mapId);
    return id === null ? null : { id };
  });
  if (!hit) {
    throw AppError.notFound(`地图 ${mapId} 对应区域不存在`);
  }
  return hit.id;
}

/** 区域 Boss 列表（含子区域），Key 掉落由 MCP 工具层按 boss 调 get_loot_table / getNpcDrops */
export async function getZoneBosses(id: number, limit = 10): Promise<ZoneCreature[]> {
  await getZoneDetail(id);
  const zoneIds = await getZoneDescendantIds(id);
  const bosses = await getOrSetCached(`zone:${id}:bosses:${limit}`, () =>
    zoneRepo.findZoneBosses(zoneIds, limit),
  );
  return bosses ?? [];
}

export async function getZoneNames(
  ids: readonly number[],
): Promise<Map<number, zoneRepo.ZoneName>> {
  return zoneRepo.findZoneNames(ids);
}
