import type {
  ItemDetail,
  ItemListQuery,
  ItemSource,
  ItemSummary,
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
    quality: params.quality,
    minIlvl: params.minIlvl,
    maxIlvl: params.maxIlvl,
    slot: params.slot,
    bonding: params.bonding,
    sort: params.sort,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchItemDetail(id: number): Promise<ItemDetail> {
  return apiGet<ItemDetail>(`/items/${id}`);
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
