import type {
  NpcDrop,
  NpcSpawn,
  ObjectDetail,
  ObjectListQuery,
  ObjectSummary,
  PaginatedResult,
  PaginationQuery,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as lootRepo from '../repositories/loot.repo.js';
import * as npcRepo from '../repositories/npc.repo.js';
import * as objectRepo from '../repositories/object.repo.js';
import { getOrSetCached } from './cache.service.js';

export async function listObjects(query: ObjectListQuery): Promise<PaginatedResult<ObjectSummary>> {
  return objectRepo.listObjects(query);
}

export async function getObjectDetail(id: number): Promise<ObjectDetail> {
  const object = await getOrSetCached(`object:${id}`, () => objectRepo.findObjectById(id));
  if (!object) {
    throw AppError.notFound(`物体 ${id} 不存在`);
  }
  return object;
}

export async function getObjectSpawns(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcSpawn>> {
  await getObjectDetail(id);
  const spawns = await getOrSetCached(
    `object:${id}:spawns:${pagination.page}:${pagination.pageSize}`,
    () => npcRepo.findEntitySpawns('gameobject', id, pagination),
  );
  return spawns ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}

/** 物体掉落（箱子 / 钓鱼池）：读物体管道产出的 loot_index（loot_type='gameobject'）并 join 物品表 */
export async function getObjectLoot(
  id: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcDrop>> {
  await getObjectDetail(id);
  const drops = await getOrSetCached(
    `object:${id}:loot:${pagination.page}:${pagination.pageSize}`,
    () => lootRepo.findLootDrops('gameobject', id, pagination),
  );
  return drops ?? { total: 0, page: pagination.page, pageSize: pagination.pageSize, items: [] };
}
