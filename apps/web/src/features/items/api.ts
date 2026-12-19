import type {
  ItemContainedIn,
  ItemSetForItem,
  ItemQuests,
  ItemRecipes,
  ItemDetail,
  ItemListQuery,
  ItemSource,
  ItemSpells,
  ItemSummary,
  ItemVendor,
  NpcDrop,
  PaginatedResult,
  PaginationQuery,
} from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type ItemListParams = Partial<ItemListQuery>;

export function fetchItems(params: ItemListParams = {}): Promise<PaginatedResult<ItemSummary>> {
  return apiGet<PaginatedResult<ItemSummary>>('/items', {
    q: params.q,
    class: params.class,
    subclass: params.subclass,
    glyphType: params.glyphType,
    quality: params.quality,
    minIlvl: params.minIlvl,
    maxIlvl: params.maxIlvl,
    minReqLevel: params.minReqLevel,
    maxReqLevel: params.maxReqLevel,
    slot: params.slot,
    bonding: params.bonding,
    side: params.side,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchItemDetail(id: number): Promise<ItemDetail> {
  return apiGet<ItemDetail>(`/items/${id}`);
}

export function fetchSameModelItems(id: number): Promise<ItemSummary[]> {
  return apiGet<{ items: ItemSummary[] }>(`/items/${id}/same-model`).then((result) => result.items);
}

export function fetchItemSetForItem(id: number): Promise<ItemSetForItem> {
  return apiGet<ItemSetForItem>(`/items/${id}/item-set`);
}

export function fetchDisenchantDrops(id: number): Promise<NpcDrop[]> {
  return apiGet<{ items: NpcDrop[] }>(`/items/${id}/disenchant`).then((result) => result.items);
}

export function fetchItemSources(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<ItemSource>> {
  return apiGet<PaginatedResult<ItemSource>>(`/items/${id}/sources`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}

export function fetchItemVendors(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<ItemVendor>> {
  return apiGet<PaginatedResult<ItemVendor>>(`/items/${id}/vendors`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}

export function fetchItemContainedIn(
  id: number,
  pagination: Partial<PaginationQuery> = {},
): Promise<PaginatedResult<ItemContainedIn>> {
  return apiGet<PaginatedResult<ItemContainedIn>>(`/items/${id}/contained-in`, {
    page: pagination.page,
    pageSize: pagination.pageSize,
  });
}

export function fetchItemQuests(id: number): Promise<ItemQuests> {
  return apiGet<ItemQuests>(`/items/${id}/quests`);
}

export function fetchItemSpells(id: number): Promise<ItemSpells> {
  return apiGet<ItemSpells>(`/items/${id}/spells`);
}

export function fetchItemRecipes(id: number): Promise<ItemRecipes> {
  return apiGet<ItemRecipes>(`/items/${id}/recipes`);
}
