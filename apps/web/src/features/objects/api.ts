import type {
  EntityQuests,
  ObjectDetail,
  ObjectListQuery,
  ObjectLoot,
  ObjectSpawn,
  ObjectSummary,
  PaginatedResult,
  PaginationQuery,
} from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type ObjectListParams = Partial<ObjectListQuery>;

export function fetchObjects(
  params: ObjectListParams = {},
): Promise<PaginatedResult<ObjectSummary>> {
  return apiGet<PaginatedResult<ObjectSummary>>('/objects', {
    q: params.q,
    type: params.type,
    reqSkillId: params.reqSkillId,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchObjectDetail(id: number): Promise<ObjectDetail> {
  return apiGet<ObjectDetail>(`/objects/${id}`);
}

export function fetchObjectSpawns(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<ObjectSpawn>> {
  return apiGet<PaginatedResult<ObjectSpawn>>(`/objects/${id}/spawns`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}

export function fetchObjectLoot(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<ObjectLoot>> {
  return apiGet<PaginatedResult<ObjectLoot>>(`/objects/${id}/loot`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}

export function fetchObjectQuests(id: number): Promise<EntityQuests> {
  return apiGet<EntityQuests>(`/objects/${id}/quests`);
}
