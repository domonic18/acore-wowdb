import type { CreaturesTable, JsonValue, SpawnsTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  npcDetailJsonSchema,
  type NpcDetail,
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
    side: row.side,
  };
}

export function toNpcDetail(
  row: Selectable<CreaturesTable>,
  spawnZones: NpcDetail['spawnZones'] = [],
): NpcDetail {
  return {
    ...toNpcSummary(row),
    detail: npcDetailJsonSchema.parse(parseJsonColumn(row.detail_json)),
    spawnZones,
    model: null,
    previews: [],
  };
}

/** 刷新点所属区域（去重、按刷新点数降序），供详情页「位置」行展示 */
export async function findNpcSpawnZones(creatureId: number): Promise<NpcDetail['spawnZones']> {
  const rows = await getDb()
    .selectFrom('wowdb_spawns as spawn')
    .innerJoin('wowdb_zones as zone', 'zone.id', 'spawn.zone_id')
    .select((eb) => [
      'zone.id as zone_id',
      'zone.name_zh as name_zh',
      'zone.name_en as name_en',
      eb.fn.count<number>('spawn.id').as('spawn_count'),
    ])
    .where('spawn.entity_type', '=', 'creature')
    .where('spawn.entity_id', '=', creatureId)
    .groupBy('zone.id')
    .orderBy('spawn_count', 'desc')
    .orderBy('zone.id', 'asc')
    .limit(10)
    .execute();
  return rows.map((row) => ({ id: row.zone_id, nameZh: row.name_zh, nameEn: row.name_en }));
}

/** 刷新点行 left join wowdb_zones 的投影（区域名用于位置行展示） */
export type SpawnWithZoneRow = Selectable<SpawnsTable> & {
  zone_name_zh: string | null;
  zone_name_en: string | null;
};

export function toNpcSpawn(row: SpawnWithZoneRow): NpcSpawn {
  return {
    id: row.id,
    guid: row.guid,
    mapId: row.map_id,
    zoneId: row.zone_id,
    zoneNameZh: row.zone_name_zh ?? '',
    zoneNameEn: row.zone_name_en ?? '',
    floor: row.floor,
    areaX: row.area_x,
    areaY: row.area_y,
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
  if (query.side !== undefined) base = base.where('side', '=', query.side);
  if (query.zoneId !== undefined) base = base.where('zone_id', '=', query.zoneId);
  if (query.npcFlags !== undefined) {
    base = base.where(sql<boolean>`(npc_flags & ${query.npcFlags}) <> 0`);
  }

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
  const [row, spawnZones] = await Promise.all([
    getDb().selectFrom('wowdb_creatures').selectAll().where('id', '=', id).executeTakeFirst(),
    findNpcSpawnZones(id),
  ]);
  return row ? toNpcDetail(row, spawnZones) : null;
}

/** 按实体读刷新点并 left join 区域名；NPC 与物体共用（entity_type 区分） */
export async function findEntitySpawns(
  entityType: SpawnsTable['entity_type'],
  entityId: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcSpawn>> {
  const db = getDb();
  const base = db
    .selectFrom('wowdb_spawns as spawn')
    .leftJoin('wowdb_zones as zone', 'zone.id', 'spawn.zone_id')
    .where('spawn.entity_type', '=', entityType)
    .where('spawn.entity_id', '=', entityId);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
      .selectAll('spawn')
      .select(['zone.name_zh as zone_name_zh', 'zone.name_en as zone_name_en'])
      .orderBy('spawn.map_id', 'asc')
      .orderBy('spawn.guid', 'asc')
      .orderBy('spawn.id', 'asc')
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

export async function findNpcSpawns(
  creatureId: number,
  pagination: PaginationQuery,
): Promise<PaginatedResult<NpcSpawn>> {
  return findEntitySpawns('creature', creatureId, pagination);
}
