import type {
  ItemContainedIn,
  ItemDetail,
  ItemListQuery,
  ItemSource,
  ItemSummary,
  ItemVendor,
  NpcDrop,
  PaginatedResult,
  PaginationQuery,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as itemRepo from '../repositories/item.repo.js';
import * as lootRepo from '../repositories/loot.repo.js';
import * as vendorRepo from '../repositories/vendor.repo.js';
import { getOrSetCached } from './cache.service.js';
import { getEntityModel } from './model.service.js';
import { getEntityPreviews } from './preview.service.js';
import { getEntitySounds } from './sound.service.js';

export async function listItems(query: ItemListQuery): Promise<PaginatedResult<ItemSummary>> {
  if (query.minIlvl !== undefined && query.maxIlvl !== undefined && query.minIlvl > query.maxIlvl) {
    throw AppError.badRequest('minIlvl 不能大于 maxIlvl');
  }
  if (
    query.minReqLevel !== undefined &&
    query.maxReqLevel !== undefined &&
    query.minReqLevel > query.maxReqLevel
  ) {
    throw AppError.badRequest('minReqLevel 不能大于 maxReqLevel');
  }
  return itemRepo.listItems(query);
}

export async function getItemDetail(id: number): Promise<ItemDetail> {
  const item = await getOrSetCached(`item:${id}`, () => itemRepo.findItemById(id));
  if (!item) {
    throw AppError.notFound(`物品 ${id} 不存在`);
  }
  const [sounds, model, previews] = await Promise.all([
    getEntitySounds('item', id),
    getEntityModel('item', item.displayId),
    getEntityPreviews('item', id),
  ]);
  return { ...item, sounds, model, previews };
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

/** 同模型：共享 display_id 的其他物品（外观相同、名字不同），上限 50 条 */
export async function getSameModelItems(id: number): Promise<ItemSummary[]> {
  const item = await getItemDetail(id);
  if (item.displayId === 0) return [];
  return itemRepo.findSameModelItems(item.displayId, id);
}

const DISENCHANT_DROPS_LIMIT = 50;

/** 分解产物：按 item_template.DisenchantID 读 loot_index（loot_type='disenchant'）；模板最多 2–3 行，不分页 */
export async function getItemDisenchantDrops(id: number): Promise<NpcDrop[]> {
  const item = await getItemDetail(id);
  if (item.detail.disenchantId === 0) return [];
  const drops = await getOrSetCached(`item:${id}:disenchant`, () =>
    lootRepo.findLootDrops('disenchant', item.detail.disenchantId, {
      page: 1,
      pageSize: DISENCHANT_DROPS_LIMIT,
    }),
  );
  return drops?.items ?? [];
}

/** 出售于：读商人管道产出的 wowdb_vendors ⋈ wowdb_creatures（含代价与商人所在区域） */
export async function getItemVendors(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<ItemVendor>> {
  await getItemDetail(id);
  const vendors = await getOrSetCached(
    `item:${id}:vendors:${pagination.page}:${pagination.pageSize}`,
    () => vendorRepo.findItemVendors(id, pagination),
  );
  return vendors ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}

/** 包含于：loot_index(loot_type='item') 以容器物品 ID 为 source_id，反查锁盒 / 包裹 */
export async function getItemContainedIn(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<ItemContainedIn>> {
  await getItemDetail(id);
  const containers = await getOrSetCached(
    `item:${id}:contained-in:${pagination.page}:${pagination.pageSize}`,
    () => itemRepo.findItemContainedIn(id, pagination),
  );
  return (
    containers ?? {
      total: 0,
      page: pagination.page,
      pageSize: pagination.pageSize,
      items: [],
    }
  );
}
