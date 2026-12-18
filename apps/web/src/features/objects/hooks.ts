import { PAGINATION } from '@acore-wowdb/shared';

import { useQuery } from '@tanstack/react-query';

import {
  fetchObjectDetail,
  fetchObjectLoot,
  fetchObjectQuests,
  fetchObjectSpawns,
  fetchObjects,
  type ObjectListParams,
} from './api';

export function useObjects(params: ObjectListParams) {
  return useQuery({
    queryKey: ['objects', params],
    queryFn: () => fetchObjects(params),
  });
}

export function useObjectDetail(id: number) {
  return useQuery({
    queryKey: ['object', id],
    queryFn: () => fetchObjectDetail(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useObjectSpawns(id: number, page = 1, pageSize = PAGINATION.defaultPageSize) {
  return useQuery({
    queryKey: ['object-spawns', id, page, pageSize],
    queryFn: () => fetchObjectSpawns(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useObjectLoot(id: number, page = 1, pageSize = PAGINATION.defaultPageSize) {
  return useQuery({
    queryKey: ['object-loot', id, page, pageSize],
    queryFn: () => fetchObjectLoot(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useObjectQuests(id: number) {
  return useQuery({
    queryKey: ['object-quests', id],
    queryFn: () => fetchObjectQuests(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}
