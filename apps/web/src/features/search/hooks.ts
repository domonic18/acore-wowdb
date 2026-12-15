import { useQuery } from '@tanstack/react-query';

import { useDebouncedValue } from '../../lib/use-debounced-value';
import { fetchOverview, fetchSuggest, type SearchParams, searchEntities } from './api';

const SUGGEST_DEBOUNCE_MS = 200;

/** UI 组件禁止裸调 fetch：统一由本文件封装 TanStack Query hooks */
export function useSearch(params: SearchParams, enabled = true) {
  return useQuery({
    queryKey: ['search', params],
    queryFn: () => searchEntities(params),
    enabled: enabled && params.q.trim().length > 0,
  });
}

/** 联想：输入 200ms 防抖后才发请求，关键词为空时不请求 */
export function useSuggest(keyword: string) {
  const debounced = useDebouncedValue(keyword.trim(), SUGGEST_DEBOUNCE_MS);
  return useQuery({
    queryKey: ['search-suggest', debounced],
    queryFn: () => fetchSuggest(debounced),
    enabled: debounced.length > 0,
    staleTime: 5 * 60 * 1000,
  });
}

/** 搜索总览：按类型分组（每类型 ≤8 行 + 总数），用于结果页分 tab */
export function useSearchOverview(keyword: string) {
  const trimmed = keyword.trim();
  return useQuery({
    queryKey: ['search-overview', trimmed],
    queryFn: () => fetchOverview(trimmed),
    enabled: trimmed.length > 0,
    staleTime: 5 * 60 * 1000,
  });
}
