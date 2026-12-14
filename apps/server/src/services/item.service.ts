import type {
  ItemDetail,
  ItemListQuery,
  ItemSource,
  ItemSummary,
  PaginatedResult,
  PaginationQuery,
  SearchHit,
  SearchQuery,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as itemRepo from '../repositories/item.repo.js';
import * as searchRepo from '../repositories/search.repo.js';
import { getOrSetCached } from './cache.service.js';

export async function listItems(query: ItemListQuery): Promise<PaginatedResult<ItemSummary>> {
  if (query.minIlvl !== undefined && query.maxIlvl !== undefined && query.minIlvl > query.maxIlvl) {
    throw AppError.badRequest('minIlvl 不能大于 maxIlvl');
  }
  return itemRepo.listItems(query);
}

export async function getItemDetail(id: number): Promise<ItemDetail> {
  const item = await getOrSetCached(`item:${id}`, () => itemRepo.findItemById(id));
  if (!item) {
    throw AppError.notFound(`物品 ${id} 不存在`);
  }
  return item;
}

export async function getItemSources(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<ItemSource>> {
  await getItemDetail(id);
  const sources = await getOrSetCached(
    `item:${id}:sources:${pagination.page}:${pagination.pageSize}`,
    () => itemRepo.findItemSources(id, pagination),
  );
  return sources ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}

export async function searchEntities(query: SearchQuery): Promise<PaginatedResult<SearchHit>> {
  return searchRepo.searchEntities(query);
}
