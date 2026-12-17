import type {
  PaginatedResult,
  PaginationQuery,
  ZoneCreature,
  ZoneDetail,
  ZoneListQuery,
  ZoneObject,
  ZoneSummary,
} from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type ZoneListParams = Partial<ZoneListQuery>;

export function fetchZones(params: ZoneListParams = {}): Promise<PaginatedResult<ZoneSummary>> {
  return apiGet<PaginatedResult<ZoneSummary>>('/zones', {
    q: params.q,
    type: params.type,
    expansion: params.expansion,
    mapId: params.mapId,
    topOnly: params.topOnly,
    parent: params.parent,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchZoneDetail(id: number): Promise<ZoneDetail> {
  return apiGet<ZoneDetail>(`/zones/${id}`);
}

export function fetchZoneCreatures(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<ZoneCreature>> {
  return apiGet<PaginatedResult<ZoneCreature>>(`/zones/${id}/creatures`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}

export function fetchZoneObjects(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<ZoneObject>> {
  return apiGet<PaginatedResult<ZoneObject>>(`/zones/${id}/objects`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}
