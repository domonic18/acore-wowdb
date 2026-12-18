import { PAGINATION } from '@acore-wowdb/shared';

import { useQuery } from '@tanstack/react-query';

import {
  fetchNpcDetail,
  fetchNpcDrops,
  fetchNpcQuests,
  fetchNpcs,
  fetchNpcSells,
  fetchNpcSpawns,
  fetchNpcTrains,
  type NpcListParams,
} from './api';

export function useNpcs(params: NpcListParams) {
  return useQuery({
    queryKey: ['npcs', params],
    queryFn: () => fetchNpcs(params),
  });
}

export function useNpcDetail(id: number) {
  return useQuery({
    queryKey: ['npc', id],
    queryFn: () => fetchNpcDetail(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useNpcDrops(id: number, page = 1, pageSize = PAGINATION.defaultPageSize) {
  return useQuery({
    queryKey: ['npc-drops', id, page, pageSize],
    queryFn: () => fetchNpcDrops(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useNpcSpawns(id: number, page = 1, pageSize = PAGINATION.defaultPageSize) {
  return useQuery({
    queryKey: ['npc-spawns', id, page, pageSize],
    queryFn: () => fetchNpcSpawns(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}

/** 仅商人位 NPC 才请求（调用方按 npcFlags & NPC_VENDOR_MASK 决定 enabled） */
export function useNpcSells(
  id: number,
  page = 1,
  pageSize = PAGINATION.defaultPageSize,
  enabled = true,
) {
  return useQuery({
    queryKey: ['npc-sells', id, page, pageSize],
    queryFn: () => fetchNpcSells(id, { page, pageSize }),
    enabled: enabled && Number.isInteger(id) && id > 0,
  });
}

export function useNpcQuests(id: number) {
  return useQuery({
    queryKey: ['npc-quests', id],
    queryFn: () => fetchNpcQuests(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useNpcTrains(id: number) {
  return useQuery({
    queryKey: ['npc-trains', id],
    queryFn: () => fetchNpcTrains(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}
