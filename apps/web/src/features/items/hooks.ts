import { PAGINATION } from '@acore-wowdb/shared';

import { useQuery } from '@tanstack/react-query';

import {
  fetchDisenchantDrops,
  fetchItemContainedIn,
  fetchItemDetail,
  fetchItemQuests,
  fetchItemRecipes,
  fetchItemSpells,
  fetchItems,
  fetchItemSetForItem,
  fetchItemSources,
  fetchItemVendors,
  fetchSameModelItems,
  type ItemListParams,
} from './api';

export function useItems(params: ItemListParams) {
  return useQuery({
    queryKey: ['items', params],
    queryFn: () => fetchItems(params),
  });
}

export function useItemDetail(id: number) {
  return useQuery({
    queryKey: ['item', id],
    queryFn: () => fetchItemDetail(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useItemSources(id: number, page = 1, pageSize = PAGINATION.defaultPageSize) {
  return useQuery({
    queryKey: ['item-sources', id, page, pageSize],
    queryFn: () => fetchItemSources(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useSameModelItems(id: number, displayId: number) {
  return useQuery({
    queryKey: ['item-same-model', id],
    queryFn: () => fetchSameModelItems(id),
    enabled: Number.isInteger(id) && id > 0 && displayId > 0,
  });
}

export function useItemDisenchantDrops(id: number, disenchantId: number) {
  return useQuery({
    queryKey: ['item-disenchant', id],
    queryFn: () => fetchDisenchantDrops(id),
    enabled: Number.isInteger(id) && id > 0 && disenchantId > 0,
  });
}

export function useItemVendors(id: number, page = 1, pageSize = PAGINATION.defaultPageSize) {
  return useQuery({
    queryKey: ['item-vendors', id, page, pageSize],
    queryFn: () => fetchItemVendors(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useItemContainedIn(id: number, page = 1, pageSize = PAGINATION.defaultPageSize) {
  return useQuery({
    queryKey: ['item-contained-in', id, page, pageSize],
    queryFn: () => fetchItemContainedIn(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useItemQuests(id: number) {
  return useQuery({
    queryKey: ['item-quests', id],
    queryFn: () => fetchItemQuests(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useItemSpells(id: number) {
  return useQuery({
    queryKey: ['item-spells', id],
    queryFn: () => fetchItemSpells(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useItemRecipes(id: number) {
  return useQuery({
    queryKey: ['item-recipes', id],
    queryFn: () => fetchItemRecipes(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

/** 「所属套装」区；物品无套装时接口返回 { itemSet: null } */
export function useItemSetForItem(id: number) {
  return useQuery({
    queryKey: ['item-set-for-item', id],
    queryFn: () => fetchItemSetForItem(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}
