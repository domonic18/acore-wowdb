import type {
  EntityType,
  PaginatedResult,
  SearchHit,
  SearchOverview,
  SearchOverviewGroup,
  SearchSuggest,
} from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type { SearchHit, SearchOverviewGroup };

export interface SearchParams {
  q: string;
  type?: EntityType;
  page?: number;
  pageSize?: number;
}

export function searchEntities(params: SearchParams): Promise<PaginatedResult<SearchHit>> {
  return apiGet<PaginatedResult<SearchHit>>('/search', {
    q: params.q,
    type: params.type,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export function fetchSuggest(keyword: string): Promise<SearchHit[]> {
  return apiGet<SearchSuggest>('/search/suggest', { q: keyword }).then(
    (result) => result.suggestions,
  );
}

export function fetchOverview(keyword: string): Promise<SearchOverviewGroup[]> {
  return apiGet<SearchOverview>('/search/overview', { q: keyword }).then((result) => result.groups);
}
