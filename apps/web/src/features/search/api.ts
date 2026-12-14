import type { EntityType, PaginatedResult, SearchHit } from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

export type { SearchHit };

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
