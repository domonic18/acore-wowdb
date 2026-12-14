import type { EntityType, PaginatedResult } from '@acore-wowdb/shared';

import { apiGet } from '../../lib/api';

/** 检索结果 DTO：仓储层 snake_case 列已统一映射为 camelCase */
export interface SearchHit {
  entityType: EntityType;
  entityId: number;
  nameZh: string;
  nameEn: string;
  subTextZh: string;
  icon: string;
  quality: number;
  itemLevel: number;
  reqLevel: number;
}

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
