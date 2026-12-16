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
  const zoneIds = (await getOrSetCached(`zone:${id}:descendants`, () =>
    zoneRepo.findZoneWithDescendantIds(id),
  )) ?? [id];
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
  const zoneIds = (await getOrSetCached(`zone:${id}:descendants`, () =>
    zoneRepo.findZoneWithDescendantIds(id),
  )) ?? [id];
  const objects = await getOrSetCached(
    `zone:${id}:objects:${pagination.page}:${pagination.pageSize}`,
    () => zoneRepo.findZoneObjects(zoneIds, pagination),
  );
  return objects ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}
