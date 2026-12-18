import { PAGINATION } from '@acore-wowdb/shared';

import { useQuery } from '@tanstack/react-query';

import {
  fetchZoneCreatures,
  fetchZoneDetail,
  fetchZoneObjects,
  fetchZones,
  type ZoneListParams,
} from './api';

export function useZones(params: ZoneListParams, enabled = true) {
  return useQuery({
    queryKey: ['zones', params],
    queryFn: () => fetchZones(params),
    enabled,
  });
}

export function useZoneDetail(id: number) {
  return useQuery({
    queryKey: ['zone', id],
    queryFn: () => fetchZoneDetail(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useZoneCreatures(id: number, page = 1, pageSize = PAGINATION.defaultPageSize) {
  return useQuery({
    queryKey: ['zone-creatures', id, page, pageSize],
    queryFn: () => fetchZoneCreatures(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useZoneObjects(id: number, page = 1, pageSize = PAGINATION.defaultPageSize) {
  return useQuery({
    queryKey: ['zone-objects', id, page, pageSize],
    queryFn: () => fetchZoneObjects(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}
