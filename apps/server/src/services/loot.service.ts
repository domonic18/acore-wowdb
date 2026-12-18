import type { LootIndexTable } from '@acore-wowdb/db';
import type { EntityType, PaginatedResult, PaginationQuery } from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as lootRepo from '../repositories/loot.repo.js';
import { getOrSetCached } from './cache.service.js';
import { getItemDetail } from './item.service.js';
import { getNpcDetail } from './npc.service.js';
import { getObjectDetail } from './object.service.js';
import { getSpellDetail } from './spell.service.js';
import { getZoneDetail } from './zone.service.js';

export type { LootTableDrop } from '../repositories/loot.repo.js';

/** loot_type → 源实体类型；分解 / 剥皮 / 拾取等没有对应详情页的类型不在表内 */
export const LOOT_SOURCE_ENTITY: Readonly<
  Partial<Record<LootIndexTable['loot_type'], EntityType>>
> = {
  creature: 'npc',
  gameobject: 'object',
  item: 'item',
  spell: 'spell',
  fishing: 'zone',
};

export interface LootTableResult extends PaginatedResult<lootRepo.LootTableDrop> {
  readonly source: {
    readonly lootType: LootIndexTable['loot_type'];
    readonly sourceId: number;
    readonly nameZh: string;
    readonly nameEn: string;
  };
}

/** 源实体摘要：可解析的实体类型缺省抛 NOT_FOUND，拆解 / 钓鱼等无对应实体的类型名称留空 */
async function resolveSourceName(
  lootType: LootIndexTable['loot_type'],
  sourceId: number,
): Promise<{ nameZh: string; nameEn: string }> {
  switch (LOOT_SOURCE_ENTITY[lootType]) {
    case 'npc': {
      const npc = await getNpcDetail(sourceId);
      return { nameZh: npc.nameZh, nameEn: npc.nameEn };
    }
    case 'object': {
      const object = await getObjectDetail(sourceId);
      return { nameZh: object.nameZh, nameEn: object.nameEn };
    }
    case 'item': {
      const item = await getItemDetail(sourceId);
      return { nameZh: item.nameZh, nameEn: item.nameEn };
    }
    case 'spell': {
      const spell = await getSpellDetail(sourceId);
      return { nameZh: spell.nameZh, nameEn: spell.nameEn };
    }
    case 'zone': {
      try {
        const zone = await getZoneDetail(sourceId);
        return { nameZh: zone.nameZh, nameEn: zone.nameEn };
      } catch (error) {
        if (error instanceof AppError && error.code === 'NOT_FOUND') {
          return { nameZh: '', nameEn: '' };
        }
        throw error;
      }
    }
    default:
      return { nameZh: '', nameEn: '' };
  }
}

/** MCP get_loot_table：按 (lootType, sourceId) 查过滤分页后的展开掉落表 + 源实体摘要 */
export async function getLootTable(
  lootType: LootIndexTable['loot_type'],
  sourceId: number,
  filter: lootRepo.LootTableFilter,
  pagination: PaginationQuery,
): Promise<LootTableResult> {
  const cacheSegment = [
    'loot-table',
    lootType,
    sourceId,
    filter.difficultyTag ?? '*',
    filter.minQuality ?? '*',
    filter.minChance ?? '*',
    pagination.page,
    pagination.pageSize,
  ].join(':');
  const result = await getOrSetCached(cacheSegment, async () => {
    const [source, drops] = await Promise.all([
      resolveSourceName(lootType, sourceId),
      lootRepo.findLootTableRows(lootType, sourceId, filter, pagination),
    ]);
    return {
      source: { lootType, sourceId, nameZh: source.nameZh, nameEn: source.nameEn },
      ...drops,
    };
  });
  if (!result) {
    return {
      source: { lootType, sourceId, nameZh: '', nameEn: '' },
      total: 0,
      page: pagination.page,
      pageSize: pagination.pageSize,
      items: [],
    };
  }
  return result;
}
