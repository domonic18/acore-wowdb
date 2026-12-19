import type {
  EntityQuests,
  NpcDetail,
  NpcDrop,
  NpcListQuery,
  NpcSell,
  NpcSpawn,
  NpcSummary,
  NpcTrains,
  PaginatedResult,
  PaginationQuery,
} from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type NpcListParams = Partial<NpcListQuery>;

export function fetchNpcs(params: NpcListParams = {}): Promise<PaginatedResult<NpcSummary>> {
  return apiGet<PaginatedResult<NpcSummary>>('/npcs', {
    q: params.q,
    type: params.type,
    rank: params.rank,
    family: params.family,
    minLevel: params.minLevel,
    maxLevel: params.maxLevel,
    isBoss: params.isBoss,
    side: params.side,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchNpcDetail(id: number): Promise<NpcDetail> {
  return apiGet<NpcDetail>(`/npcs/${id}`);
}

export function fetchNpcDrops(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<NpcDrop>> {
  return apiGet<PaginatedResult<NpcDrop>>(`/npcs/${id}/drops`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}

export function fetchNpcSpawns(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<NpcSpawn>> {
  return apiGet<PaginatedResult<NpcSpawn>>(`/npcs/${id}/spawns`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}

export function fetchNpcSells(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<NpcSell>> {
  return apiGet<PaginatedResult<NpcSell>>(`/npcs/${id}/sells`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}

export function fetchNpcQuests(id: number): Promise<EntityQuests> {
  return apiGet<EntityQuests>(`/npcs/${id}/quests`);
}

export function fetchNpcTrains(id: number): Promise<NpcTrains> {
  return apiGet<NpcTrains>(`/npcs/${id}/trains`);
}
