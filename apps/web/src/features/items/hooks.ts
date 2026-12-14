import { useQuery } from '@tanstack/react-query';

import { fetchItemDetail, fetchItems, fetchItemSources, type ItemListParams } from './api';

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

export function useItemSources(id: number, page = 1, pageSize = 20) {
  return useQuery({
    queryKey: ['item-sources', id, page, pageSize],
    queryFn: () => fetchItemSources(id, { page, pageSize }),
    enabled: Number.isInteger(id) && id > 0,
  });
}
