import type {
  PaginatedResult,
  SearchHit,
  SearchKeywordQuery,
  SearchOverviewGroup,
  SearchQuery,
} from '@acore-wowdb/shared';

import * as searchRepo from '../repositories/search.repo.js';
import type { McpSearchInput, McpSearchResult } from '../repositories/search.repo.js';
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

/** MCP search_database：支持多类型子集与 read_full 的 includeHidden，短 TTL 缓存与总览同口径 */
export async function searchForMcp(input: McpSearchInput): Promise<McpSearchResult> {
  const typesKey =
    input.types && input.types.length > 0 ? [...input.types].sort().join(',') : 'all';
  const cacheKey = `mcp:search:${typesKey}:${input.includeHidden ? 'h' : 'v'}:${input.limit}:${encodeURIComponent(input.q)}`;
  const cached = await getOrSetCached(
    cacheKey,
    () => searchRepo.searchMcpRows(input),
    SEARCH_CACHE_TTL_SEC,
  );
  return cached ?? { total: 0, items: [] };
}
