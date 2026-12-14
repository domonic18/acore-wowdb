import { useQuery } from '@tanstack/react-query';

import { type SearchParams, searchEntities } from './api';

/** UI 组件禁止裸调 fetch：统一由本文件封装 TanStack Query hooks */
export function useSearch(params: SearchParams) {
  return useQuery({
    queryKey: ['search', params],
    queryFn: () => searchEntities(params),
    enabled: params.q.trim().length > 0,
  });
}
