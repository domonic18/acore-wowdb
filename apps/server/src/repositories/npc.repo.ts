import type { CreaturesTable, JsonValue, SpawnsTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  npcDetailJsonSchema,
  type NpcDetail,
  type NpcDrop,
  type NpcListQuery,
  type NpcSort,
  type NpcSpawn,
  type NpcSummary,
  type PaginatedResult,
  type PaginationQuery,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { escapeLike, parseJsonColumn } from './item.repo.js';

/** wowdb_loot_index join wowdb_items 的投影行 */
export interface NpcDropRow {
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

function parseDifficultyIds(raw: JsonValue | null): number[] {
  if (raw === null) return [];
  const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (value): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0,
  );
}

export function toNpcSummary(row: Selectable<CreaturesTable>): NpcSummary {
  // 类型 / 家族中文名物理上存于 detail_json（DBC 为真相源），列表拍平以便筛选面板直接用
  const detail = npcDetailJsonSchema.parse(parseJsonColumn(row.detail_json));
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    subNameZh: row.sub_name_zh,
    subNameEn: row.sub_name_en,
    icon: row.icon,
    displayId: row.display_id,
    minLevel: row.min_level,
    maxLevel: row.max_level,
    rankType: row.rank_type,
    creatureType: row.creature_type,
    typeNameZh: detail.typeNameZh,
    familyId: row.family_id,
    familyNameZh: detail.familyNameZh,
    factionId: row.faction_id,
    npcFlags: row.npc_flags,
    zoneId: row.zone_id,
    baseCreatureId: row.base_creature_id,
    difficultyIds: parseDifficultyIds(row.difficulty_ids_json),
    isBoss: row.is_boss === 1,
    cuFlags: row.cu_flags,
  };
}

export function toNpcDetail(row: Selectable<CreaturesTable>): NpcDetail {
  return {
    ...toNpcSummary(row),
    detail: npcDetailJsonSchema.parse(parseJsonColumn(row.detail_json)),
  };
}

export function toNpcDrop(row: NpcDropRow): NpcDrop {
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

export function toNpcSpawn(row: Selectable<SpawnsTable>): NpcSpawn {
  return {
    id: row.id,
    guid: row.guid,
    mapId: row.map_id,
    zoneId: row.zone_id,
    floor: row.floor,
    worldX: row.world_x,
    worldY: row.world_y,
    worldZ: row.world_z,
    respawnSec: row.respawn_sec,
    spawnMask: row.spawn_mask,
    phaseMask: row.phase_mask,
  };
}

// level 排序取 max_level：列表展示的是等级区间，按上限排序才对「高级怪靠前」有确定语义
const SORT_COLUMNS: Record<NpcSort, { column: keyof CreaturesTable; direction: 'asc' | 'desc' }> = {
  id: { column: 'id', direction: 'asc' },
  '-id': { column: 'id', direction: 'desc' },
  level: { column: 'max_level', direction: 'asc' },
  '-level': { column: 'max_level', direction: 'desc' },
  name: { column: 'name_zh', direction: 'asc' },
  '-name': { column: 'name_zh', direction: 'desc' },
};

export async function listNpcs(query: NpcListQuery): Promise<PaginatedResult<NpcSummary>> {
  const db = getDb();
  let base = db
    .selectFrom('wowdb_creatures')
    .where(sql<boolean>`(cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`);

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [eb('name_zh', 'like', likePattern), eb('name_en', 'like', likePattern)];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.type !== undefined) base = base.where('creature_type', '=', query.type);
  if (query.rank !== undefined) base = base.where('rank_type', '=', query.rank);
  if (query.family !== undefined) base = base.where('family_id', '=', query.family);
  // NPC 等级是区间：筛选区间与 [min_level, max_level] 有交集即命中
  if (query.minLevel !== undefined) base = base.where('max_level', '>=', query.minLevel);
  if (query.maxLevel !== undefined) base = base.where('min_level', '<=', query.maxLevel);
  if (query.isBoss !== undefined) base = base.where('is_boss', '=', query.isBoss ? 1 : 0);

  const sortSpec = SORT_COLUMNS[query.sort];
  const offset = (query.page - 1) * query.pageSize;

  let dataQuery = base.selectAll().orderBy(sortSpec.column, sortSpec.direction);
  if (sortSpec.column !== 'id') {
    dataQuery = dataQuery.orderBy('id', 'asc');
  }

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    dataQuery.limit(query.pageSize).offset(offset).execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toNpcSummary),
  };
}

export async function findNpcById(id: number): Promise<NpcDetail | null> {
  const row = await getDb()
    .selectFrom('wowdb_creatures')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirst();
  return row ? toNpcDetail(row) : null;
}

/** NPC 掉落不重建：直接读物品管道产出的 wowdb_loot_index（loot_type='creature'）并 join 物品表 */
export async function findNpcDrops(
  creatureId: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcDrop>> {
  const db = getDb();
  const base = db
    .selectFrom('wowdb_loot_index as loot')
    .innerJoin('wowdb_items as item', 'item.id', 'loot.item_id')
    .where('loot.loot_type', '=', 'creature')
    .where('loot.source_id', '=', creatureId);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .select([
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
      ])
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
    items: rows.map(toNpcDrop),
  };
}

export async function findNpcSpawns(
  creatureId: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcSpawn>> {
  const db = getDb();
  const base = db
    .selectFrom('wowdb_spawns')
    .where('entity_type', '=', 'creature')
    .where('entity_id', '=', creatureId);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll()
      .orderBy('map_id', 'asc')
      .orderBy('guid', 'asc')
      .orderBy('id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows.map(toNpcSpawn),
  };
}
