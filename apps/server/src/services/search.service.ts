import type {
  PaginatedResult,
  SearchHit,
  SearchKeywordQuery,
  SearchOverviewGroup,
  SearchQuery,
} from '@acore-wowdb/shared';

import * as searchRepo from '../repositories/search.repo.js';
import { getOrSetCached } from './cache.service.js';

/** 联想 / 总览随用户逐字输入产生大量长尾前缀，命中率高但键多，TTL 收短到 5 分钟 */
const SEARCH_CACHE_TTL_SEC = 300;

function cacheSegment(prefix: string, keyword: string): string {
  return `${prefix}${encodeURIComponent(keyword)}`;
}

export async function searchEntities(query: SearchQuery): Promise<PaginatedResult<SearchHit>> {
  return searchRepo.searchEntities(query);
}

export async function suggest(query: SearchKeywordQuery): Promise<SearchHit[]> {
  const cached = await getOrSetCached(
    cacheSegment('search:suggest:', query.q),
    async () => ({ suggestions: await searchRepo.suggestEntities(query) }),
    SEARCH_CACHE_TTL_SEC,
  );
  return cached?.suggestions ?? [];
}

export async function overview(query: SearchKeywordQuery): Promise<SearchOverviewGroup[]> {
  const cached = await getOrSetCached(
    cacheSegment('search:overview:', query.q),
    async () => ({ groups: await searchRepo.searchOverview(query) }),
    SEARCH_CACHE_TTL_SEC,
  );
  return cached?.groups ?? [];
}
