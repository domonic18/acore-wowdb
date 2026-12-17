import type { ZonesTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  zoneDetailJsonSchema,
  type PaginatedResult,
  type PaginationQuery,
  type ZoneCreature,
  type ZoneDetail,
  type ZoneListQuery,
  type ZoneObject,
  type ZoneSort,
  type ZoneSummary,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { escapeLike, parseJsonColumn } from './item.repo.js';

/** 「该区域的生物 / 物体」向下收录的子区域层数（AreaTable 最多 4 级嵌套） */
const ZONE_DESCENDANT_DEPTH = 3;

export function toZoneSummary(row: Selectable<ZonesTable>): ZoneSummary {
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    parentId: row.parent_zone_id,
    mapId: row.map_id,
    zoneType: row.zone_type,
    continentId: row.continent_id,
    minLevel: row.min_level,
    maxLevel: row.max_level,
    floorCount: row.floor_count,
    expansion: row.expansion,
    disabled: row.disabled !== 0,
  };
}

const SORT_COLUMNS: Record<ZoneSort, { column: keyof ZonesTable; direction: 'asc' | 'desc' }> = {
  id: { column: 'id', direction: 'asc' },
  '-id': { column: 'id', direction: 'desc' },
  level: { column: 'max_level', direction: 'asc' },
  '-level': { column: 'max_level', direction: 'desc' },
  name: { column: 'name_zh', direction: 'asc' },
  '-name': { column: 'name_zh', direction: 'desc' },
};

export async function listZones(query: ZoneListQuery): Promise<PaginatedResult<ZoneSummary>> {
  const db = getDb();
  let base = db.selectFrom('wowdb_zones');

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

  if (query.type !== undefined) base = base.where('zone_type', '=', query.type);
  if (query.expansion !== undefined) base = base.where('expansion', '=', query.expansion);
  if (query.topOnly) base = base.where('parent_zone_id', 'is', null);
  if (query.parent !== undefined) base = base.where('parent_zone_id', '=', query.parent);
  if (query.mapId !== undefined) base = base.where('map_id', '=', query.mapId);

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
    items: rows.map(toZoneSummary),
  };
}

export async function findZoneById(id: number): Promise<ZoneDetail | null> {
  const db = getDb();
  const row = await db
    .selectFrom('wowdb_zones as zone')
    .leftJoin('wowdb_zones as parent', 'parent.id', 'zone.parent_zone_id')
    .selectAll('zone')
    .select(['parent.name_zh as parent_name_zh', 'parent.name_en as parent_name_en'])
    .where('zone.id', '=', id)
    .executeTakeFirst();
  if (!row) return null;

  const childRow = await db
    .selectFrom('wowdb_zones')
    .select((eb) => eb.fn.countAll<number>().as('total'))
    .where('parent_zone_id', '=', id)
    .executeTakeFirst();

  const detail = zoneDetailJsonSchema.parse(parseJsonColumn(row.detail_json));
  return {
    ...toZoneSummary(row),
    parentNameZh: row.parent_name_zh ?? '',
    parentNameEn: row.parent_name_en ?? '',
    mapNameZh: detail.mapNameZh,
    childCount: Number(childRow?.total ?? 0),
    detail,
  };
}

/** 区域自身 + 最多 3 层子区域 ID（「该区域的生物 / 物体」把子区域一并计入） */
export async function findZoneWithDescendantIds(id: number): Promise<number[]> {
  const db = getDb();
  const ids = [id];
  let frontier: number[] = [id];
  for (let depth = 0; depth < ZONE_DESCENDANT_DEPTH && frontier.length > 0; depth++) {
    const rows = await db
      .selectFrom('wowdb_zones')
      .select('id')
      .where('parent_zone_id', 'in', frontier)
      .execute();
    frontier = rows.map((row) => row.id);
    ids.push(...frontier);
  }
  return ids;
}

const visibleCreature = sql<boolean>`(creature.cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`;

export async function findZoneCreatures(
  zoneIds: readonly number[],
  pagination: PaginationQuery,
): Promise<PaginatedResult<ZoneCreature>> {
  const db = getDb();
  const base = db
    .selectFrom('wowdb_spawns as spawn')
    .innerJoin('wowdb_creatures as creature', 'creature.id', 'spawn.entity_id')
    .where('spawn.entity_type', '=', 'creature')
    .where('spawn.zone_id', 'in', [...zoneIds])
    .where(visibleCreature);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.count('creature.id').distinct().as('total')).executeTakeFirst(),
    base
      .select((eb) => [
        'creature.id as id',
        'creature.name_zh as name_zh',
        'creature.name_en as name_en',
        'creature.sub_name_zh as sub_name_zh',
        'creature.min_level as min_level',
        'creature.max_level as max_level',
        'creature.rank_type as rank_type',
        'creature.is_boss as is_boss',
        eb.fn.count<number>('spawn.id').as('spawn_count'),
      ])
      .groupBy('creature.id')
      .orderBy('spawn_count', 'desc')
      .orderBy('creature.id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows.map((row) => ({
      id: row.id,
      nameZh: row.name_zh,
      nameEn: row.name_en,
      subNameZh: row.sub_name_zh,
      minLevel: row.min_level,
      maxLevel: row.max_level,
      rankType: row.rank_type,
      isBoss: row.is_boss === 1,
      spawnCount: Number(row.spawn_count),
    })),
  };
}

const visibleObject = sql<boolean>`(object.cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`;

export async function findZoneObjects(
  zoneIds: readonly number[],
  pagination: PaginationQuery,
): Promise<PaginatedResult<ZoneObject>> {
  const db = getDb();
  const base = db
    .selectFrom('wowdb_spawns as spawn')
    .innerJoin('wowdb_objects as object', 'object.id', 'spawn.entity_id')
    .where('spawn.entity_type', '=', 'gameobject')
    .where('spawn.zone_id', 'in', [...zoneIds])
    .where(visibleObject);
  const offset = (pagination.page - 1) * pagination.pageSize;

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.count('object.id').distinct().as('total')).executeTakeFirst(),
    base
      .select((eb) => [
        'object.id as id',
        'object.name_zh as name_zh',
        'object.name_en as name_en',
        'object.object_type as object_type',
        eb.fn.count<number>('spawn.id').as('spawn_count'),
      ])
      .groupBy('object.id')
      .orderBy('spawn_count', 'desc')
      .orderBy('object.id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows.map((row) => ({
      id: row.id,
      nameZh: row.name_zh,
      nameEn: row.name_en,
      objectType: row.object_type,
      spawnCount: Number(row.spawn_count),
    })),
  };
}

/**
 * MCP get_zone(mapId)：同一 map 下可能有多个 parent 为空的候选（实例入口 / 未启用区域等），
 * 按子区域数 → 生物刷新点数 → id 升序取主区域（如 mapId=36 命中死亡矿井而非空旷海域）。
 */
export async function findMainZoneIdByMapId(mapId: number): Promise<number | null> {
  const row = await getDb()
    .selectFrom('wowdb_zones as zone')
    .select([
      'zone.id',
      sql<number>`(SELECT COUNT(*) FROM wowdb_zones child WHERE child.parent_zone_id = zone.id)`.as(
        'child_count',
      ),
      sql<number>`(SELECT COUNT(*) FROM wowdb_spawns spawn WHERE spawn.entity_type = 'creature' AND spawn.zone_id = zone.id)`.as(
        'spawn_count',
      ),
    ])
    .where('zone.map_id', '=', mapId)
    .where('zone.parent_zone_id', 'is', null)
    .orderBy('child_count', 'desc')
    .orderBy('spawn_count', 'desc')
    .orderBy('zone.id', 'asc')
    .limit(1)
    .executeTakeFirst();
  return row === undefined ? null : row.id;
}

/** 副本 Boss（is_boss = 1）及其刷新点数，按刷新点数降序 */
export async function findZoneBosses(
  zoneIds: readonly number[],
  limit: number,
): Promise<ZoneCreature[]> {
  const rows = await getDb()
    .selectFrom('wowdb_spawns as spawn')
    .innerJoin('wowdb_creatures as creature', 'creature.id', 'spawn.entity_id')
    .select((eb) => [
      'creature.id as id',
      'creature.name_zh as name_zh',
      'creature.name_en as name_en',
      'creature.sub_name_zh as sub_name_zh',
      'creature.min_level as min_level',
      'creature.max_level as max_level',
      'creature.rank_type as rank_type',
      'creature.is_boss as is_boss',
      eb.fn.count<number>('spawn.id').as('spawn_count'),
    ])
    .where('spawn.entity_type', '=', 'creature')
    .where('spawn.zone_id', 'in', [...zoneIds])
    .where('creature.is_boss', '=', 1)
    .where(visibleCreature)
    .groupBy('creature.id')
    .orderBy('spawn_count', 'desc')
    .orderBy('creature.id', 'asc')
    .limit(limit)
    .execute();
  return rows.map((row) => ({
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    subNameZh: row.sub_name_zh,
    minLevel: row.min_level,
    maxLevel: row.max_level,
    rankType: row.rank_type,
    isBoss: row.is_boss === 1,
    spawnCount: Number(row.spawn_count),
  }));
}

export interface ZoneName {
  readonly nameZh: string;
  readonly nameEn: string;
}

export async function findZoneNames(ids: readonly number[]): Promise<Map<number, ZoneName>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_zones')
    .select(['id', 'name_zh', 'name_en'])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(rows.map((row) => [row.id, { nameZh: row.name_zh, nameEn: row.name_en }]));
}
