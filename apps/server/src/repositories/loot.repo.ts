import type { LootIndexTable } from '@acore-wowdb/db';
import type { NpcDrop, PaginatedResult, PaginationQuery } from '@acore-wowdb/shared';

import { getDb } from '../db/kysely.js';

/** wowdb_loot_index join wowdb_items 的投影行（掉落 / 分解 / 容器等所有 loot_type 共用） */
export interface LootDropRow {
  readonly item_id: number;
  readonly name_zh: string;
  readonly icon: string;
  readonly quality: number;
  readonly item_level: number;
  readonly drop_chance: number;
  readonly min_count: number;
  readonly max_count: number;
  readonly loot_mode: number;
  readonly is_quest_required: number;
  readonly reference_chain: string | null;
  readonly condition_desc: string | null;
}

export interface LootTableFilter {
  readonly difficultyTag?: string;
  readonly minQuality?: number;
  readonly minChance?: number;
}

/** MCP get_loot_table 行：在通用掉落投影上补难度标签 */
export interface LootTableRow extends LootDropRow {
  readonly difficulty_tag: string;
}

const LOOT_DROP_COLUMNS = [
  'loot.item_id as item_id',
  'item.name_zh as name_zh',
  'item.icon as icon',
  'item.quality as quality',
  'item.item_level as item_level',
  'loot.drop_chance as drop_chance',
  'loot.min_count as min_count',
  'loot.max_count as max_count',
  'loot.loot_mode as loot_mode',
  'loot.is_quest_required as is_quest_required',
  'loot.reference_chain as reference_chain',
  'loot.condition_desc as condition_desc',
] as const;

export function toLootDrop(row: LootDropRow): NpcDrop {
  return {
    itemId: row.item_id,
    nameZh: row.name_zh,
    icon: row.icon,
    quality: row.quality,
    itemLevel: row.item_level,
    dropChance: row.drop_chance,
    minCount: row.min_count,
    maxCount: row.max_count,
    lootMode: row.loot_mode,
    isQuestRequired: row.is_quest_required === 1,
    referenceChain: row.reference_chain,
    conditionDesc: row.condition_desc,
  };
}

/**
 * 按 (loot_type, source_id) 读预计算掉落表并 join 物品表：source_id 语义随 loot_type 变化
 * （creature → 生物 entry，disenchant → 分解 ID，gameobject → 物体 entry）。
 */
export async function findLootDrops(
  lootType: LootIndexTable['loot_type'],
  sourceId: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcDrop>> {
  const db = getDb();
  const base = db
    .selectFrom('wowdb_loot_index as loot')
    .innerJoin('wowdb_items as item', 'item.id', 'loot.item_id')
    .where('loot.loot_type', '=', lootType)
    .where('loot.source_id', '=', sourceId);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .select([...LOOT_DROP_COLUMNS])
      .orderBy('loot.drop_chance', 'desc')
      .orderBy('loot.item_id', 'asc')
      .orderBy('loot.id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows.map(toLootDrop),
  };
}

/** MCP get_loot_table：按难度 / 最低品质 / 最低掉率过滤并分页，带难度标签原样返回 */
export async function findLootTableRows(
  lootType: LootIndexTable['loot_type'],
  sourceId: number,
  filter: LootTableFilter,
  pagination: PaginationQuery,
): Promise<PaginatedResult<LootTableRow>> {
  const db = getDb();
  let base = db
    .selectFrom('wowdb_loot_index as loot')
    .innerJoin('wowdb_items as item', 'item.id', 'loot.item_id')
    .where('loot.loot_type', '=', lootType)
    .where('loot.source_id', '=', sourceId);
  if (filter.difficultyTag !== undefined) {
    base = base.where('loot.difficulty_tag', '=', filter.difficultyTag);
  }
  if (filter.minQuality !== undefined) base = base.where('item.quality', '>=', filter.minQuality);
  if (filter.minChance !== undefined) base = base.where('loot.drop_chance', '>=', filter.minChance);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .select([...LOOT_DROP_COLUMNS, 'loot.difficulty_tag as difficulty_tag'])
      .orderBy('loot.drop_chance', 'desc')
      .orderBy('item.quality', 'desc')
      .orderBy('loot.item_id', 'asc')
      .orderBy('loot.id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows,
  };
}
