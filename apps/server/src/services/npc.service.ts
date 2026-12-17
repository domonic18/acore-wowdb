import type {
  NpcDetail,
  NpcDrop,
  NpcListQuery,
  NpcSell,
  NpcSpawn,
  NpcSummary,
  PaginatedResult,
  PaginationQuery,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as lootRepo from '../repositories/loot.repo.js';
import * as npcRepo from '../repositories/npc.repo.js';
import * as vendorRepo from '../repositories/vendor.repo.js';
import { getOrSetCached } from './cache.service.js';
import { getEntityModel } from './model.service.js';
import { getEntityPreviews } from './preview.service.js';
import { getEntitySounds } from './sound.service.js';

export async function listNpcs(query: NpcListQuery): Promise<PaginatedResult<NpcSummary>> {
  if (
    query.minLevel !== undefined &&
    query.maxLevel !== undefined &&
    query.minLevel > query.maxLevel
  ) {
    throw AppError.badRequest('minLevel 不能大于 maxLevel');
  }
  return npcRepo.listNpcs(query);
}

export async function getNpcDetail(id: number): Promise<NpcDetail> {
  const npc = await getOrSetCached(`npc:${id}`, () => npcRepo.findNpcById(id));
  if (!npc) {
    throw AppError.notFound(`NPC ${id} 不存在`);
  }
  const [sounds, model, previews] = await Promise.all([
    getEntitySounds('npc', id),
    getEntityModel('creature', npc.displayId),
    getEntityPreviews('npc', id),
  ]);
  return { ...npc, sounds, model, previews };
}

/** NPC 掉落不重建：直接读物品管道产出的 wowdb_loot_index（loot_type='creature'）并 join 物品表 */
export async function getNpcDrops(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcDrop>> {
  await getNpcDetail(id);
  const drops = await getOrSetCached(
    `npc:${id}:drops:${pagination.page}:${pagination.pageSize}`,
    () => lootRepo.findLootDrops('creature', id, pagination),
  );
  return drops ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}

export async function getNpcSpawns(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcSpawn>> {
  await getNpcDetail(id);
  const spawns = await getOrSetCached(
    `npc:${id}:spawns:${pagination.page}:${pagination.pageSize}`,
    () => npcRepo.findNpcSpawns(id, pagination),
  );
  return spawns ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}

/** 商人货架：读商人管道产出的 wowdb_vendors ⋈ wowdb_items（含代价），非商人返回空列表 */
export async function getNpcSells(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcSell>> {
  await getNpcDetail(id);
  const sells = await getOrSetCached(
    `npc:${id}:sells:${pagination.page}:${pagination.pageSize}`,
    () => vendorRepo.findNpcSells(id, pagination),
  );
  return sells ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}
