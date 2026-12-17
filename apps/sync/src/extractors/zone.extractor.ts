import type { RowDataPacket } from 'mysql2/promise';
import { CU_FLAGS } from '@acore-wowdb/shared';

import type { ZoneCreatureLevelRow } from '../parsers/zone-levels.js';
import { humanizeAreaName } from '../parsers/area-name.js';
import {
  createZoneProjector,
  type AreaNode,
  type DungeonFloorBounds,
  type MapNode,
  type WorldMapAreaBounds,
  type ZoneProjectionTables,
  type ZoneProjector,
} from '../parsers/zone-projection.js';
import type { DbcSource, OpenedDbc } from './dbc/dbc-source.js';
import {
  AREA_TABLE_FIELDS,
  AREA_TABLE_LAYOUT,
  DUNGEON_MAP_FIELDS,
  DUNGEON_MAP_LAYOUT,
  MAP_FIELDS,
  MAP_LAYOUT,
  WORLD_MAP_AREA_FIELDS,
  WORLD_MAP_AREA_LAYOUT,
} from './dbc/layouts.js';
import type { WowDbClient } from '../loaders/target-db.js';

export interface ZoneAreaEntry extends AreaNode {
  readonly continentId: number;
  readonly areaBit: number;
  readonly explorationLevel: number;
  /** 建议等级；副本 / 城市等为 -1 */
  readonly areaLevel: number;
  readonly nameZh: string;
  readonly factionGroupMask: number;
  readonly flags: number;
  readonly ambienceId: number;
  readonly zoneMusic: number;
  readonly introSound: number;
  readonly minElevation: number;
}

export interface ZoneMapEntry extends MapNode {
  readonly directory: string;
  readonly mapNameZh: string;
  /** Map.dbc EntranceMap；无入口为 -1 */
  readonly entranceMap: number;
  readonly entranceX: number;
  readonly entranceY: number;
  readonly expansion: number;
  readonly maxPlayers: number;
}

export interface ZoneTables {
  readonly areas: readonly ZoneAreaEntry[];
  readonly maps: ReadonlyMap<number, ZoneMapEntry>;
  readonly projection: ZoneProjectionTables;
  /** AreaID → enUS 名（WorldMapArea.AreaName 为单语言 enUS 文件） */
  readonly nameEnByArea: ReadonlyMap<number, string>;
  /** 实例地图的去重楼层数（按 DungeonMap.Floor 去重；缺省 1） */
  readonly floorCountByMap: ReadonlyMap<number, number>;
  /** WorldMapArea.dbc 行 ID → 投影边界（仅非零界行；任务 POI 投影按行 ID 查） */
  readonly wmaBoundsById: ReadonlyMap<number, WorldMapAreaBounds>;
  /** AreaID → 该区域对应的 WorldMapArea 行 ID 列表（仅非零界行） */
  readonly wmaIdsByArea: ReadonlyMap<number, readonly number[]>;
}

export interface ZoneExtractionResult {
  readonly tables: ZoneTables;
  readonly dbcFingerprint: string;
  readonly sourceAnchor: string;
  /** AreaTable.dbc 行数 */
  readonly totalSourceCount: number;
}

/** 指纹列宽 64，四个文件各取前 10 位十六进制，保证整体不截断 */
const FINGERPRINT_WIDTH = 10;

const ZERO_BOUNDS_TOLERANCE = 1e-6;

/** 零界行（如达拉然 4395、矿道地铁 2257）表示无贴图，不参与投影与楼层计数 */
function hasBounds(bounds: { yMin: number; yMax: number; xMin: number; xMax: number }): boolean {
  return (
    Math.abs(bounds.yMax - bounds.yMin) > ZERO_BOUNDS_TOLERANCE &&
    Math.abs(bounds.xMax - bounds.xMin) > ZERO_BOUNDS_TOLERANCE
  );
}

/**
 * 解析 AreaTable / Map / WorldMapArea / DungeonMap 四个 DBC 为纯内存表；
 * 同时产出刷新点投影器所需的索引。纯函数：零数据库 / 零文件 I/O。
 */
export function parseZoneTables(
  areaTable: OpenedDbc,
  map: OpenedDbc,
  worldMapArea: OpenedDbc,
  dungeonMap: OpenedDbc,
): ZoneTables {
  const areas: ZoneAreaEntry[] = [];
  for (let row = 0; row < areaTable.table.rowCount; row++) {
    const table = areaTable.table;
    const id = table.uint32(row, AREA_TABLE_FIELDS.ID);
    areas.push({
      id,
      mapId: table.uint32(row, AREA_TABLE_FIELDS.CONTINENT_ID),
      parentAreaId: table.uint32(row, AREA_TABLE_FIELDS.PARENT_AREA_ID),
      continentId: table.uint32(row, AREA_TABLE_FIELDS.CONTINENT_ID),
      areaBit: table.int32(row, AREA_TABLE_FIELDS.AREA_BIT),
      explorationLevel: table.uint32(row, AREA_TABLE_FIELDS.EXPLORATION_LEVEL),
      areaLevel: table.int32(row, AREA_TABLE_FIELDS.AREA_LEVEL),
      nameZh: table.string(row, AREA_TABLE_FIELDS.AREA_NAME_ZH_CN).trim(),
      factionGroupMask: table.uint32(row, AREA_TABLE_FIELDS.FACTION_GROUP_MASK),
      flags: table.uint32(row, AREA_TABLE_FIELDS.FLAGS),
      ambienceId: table.uint32(row, AREA_TABLE_FIELDS.AMBIENCE_ID),
      zoneMusic: table.uint32(row, AREA_TABLE_FIELDS.ZONE_MUSIC),
      introSound: table.uint32(row, AREA_TABLE_FIELDS.INTRO_SOUND),
      minElevation: table.float(row, AREA_TABLE_FIELDS.MIN_ELEVATION),
    });
  }

  const maps = new Map<number, ZoneMapEntry>();
  for (let row = 0; row < map.table.rowCount; row++) {
    const table = map.table;
    const id = table.uint32(row, MAP_FIELDS.ID);
    maps.set(id, {
      id,
      instanceType: table.uint32(row, MAP_FIELDS.INSTANCE_TYPE),
      areaTableId: table.uint32(row, MAP_FIELDS.AREA_TABLE_ID),
      directory: table.string(row, MAP_FIELDS.DIRECTORY).trim(),
      mapNameZh: table.string(row, MAP_FIELDS.MAP_NAME_ZH_CN).trim(),
      entranceMap: table.int32(row, MAP_FIELDS.ENTRANCE_MAP),
      entranceX: table.float(row, MAP_FIELDS.ENTRANCE_X),
      entranceY: table.float(row, MAP_FIELDS.ENTRANCE_Y),
      expansion: table.uint32(row, MAP_FIELDS.EXPANSION),
      maxPlayers: table.uint32(row, MAP_FIELDS.MAX_PLAYERS),
    });
  }

  const wmaByMap = new Map<number, WorldMapAreaBounds[]>();
  const wmaByArea = new Map<number, WorldMapAreaBounds>();
  const wmaBoundsById = new Map<number, WorldMapAreaBounds>();
  const wmaIdsByArea = new Map<number, number[]>();
  const nameEnByArea = new Map<number, string>();
  for (let row = 0; row < worldMapArea.table.rowCount; row++) {
    const table = worldMapArea.table;
    const wmaId = table.uint32(row, WORLD_MAP_AREA_FIELDS.ID);
    const name = table.string(row, WORLD_MAP_AREA_FIELDS.AREA_NAME).trim();
    const areaId = table.uint32(row, WORLD_MAP_AREA_FIELDS.AREA_ID);
    if (name) nameEnByArea.set(areaId, humanizeAreaName(name));
    const bounds: WorldMapAreaBounds = {
      areaId,
      // Loc0/Loc1 为 Y 轴上下界、Loc2/Loc3 为 X 轴左右界（存储顺序为 大,小）
      yMin: table.float(row, WORLD_MAP_AREA_FIELDS.LOC1),
      yMax: table.float(row, WORLD_MAP_AREA_FIELDS.LOC0),
      xMin: table.float(row, WORLD_MAP_AREA_FIELDS.LOC3),
      xMax: table.float(row, WORLD_MAP_AREA_FIELDS.LOC2),
    };
    if (!hasBounds(bounds)) continue;
    wmaBoundsById.set(wmaId, bounds);
    const ids = wmaIdsByArea.get(areaId);
    if (ids) ids.push(wmaId);
    else wmaIdsByArea.set(areaId, [wmaId]);
    const mapId = table.uint32(row, WORLD_MAP_AREA_FIELDS.MAP_ID);
    const bucket = wmaByMap.get(mapId);
    if (bucket) bucket.push(bounds);
    else wmaByMap.set(mapId, [bounds]);
    if (!wmaByArea.has(areaId)) wmaByArea.set(areaId, bounds);
  }

  const floorsByMap = new Map<number, DungeonFloorBounds[]>();
  for (let row = 0; row < dungeonMap.table.rowCount; row++) {
    const table = dungeonMap.table;
    // DungeonMap 与 WorldMapArea 存储顺序相反：先小后大
    const bounds: DungeonFloorBounds = {
      floor: table.uint32(row, DUNGEON_MAP_FIELDS.FLOOR),
      yMin: table.float(row, DUNGEON_MAP_FIELDS.LOC_Y_0),
      yMax: table.float(row, DUNGEON_MAP_FIELDS.LOC_Y_1),
      xMin: table.float(row, DUNGEON_MAP_FIELDS.LOC_X_0),
      xMax: table.float(row, DUNGEON_MAP_FIELDS.LOC_X_1),
    };
    if (!hasBounds(bounds)) continue;
    const mapId = table.uint32(row, DUNGEON_MAP_FIELDS.MAP_ID);
    const bucket = floorsByMap.get(mapId);
    if (!bucket) {
      floorsByMap.set(mapId, [bounds]);
      continue;
    }
    // DungeonMap 同层可能有多行（多个包围盒），合并为并集包围盒
    const existing = bucket.find((entry) => entry.floor === bounds.floor);
    if (existing) {
      bucket[bucket.indexOf(existing)] = {
        floor: existing.floor,
        yMin: Math.min(existing.yMin, bounds.yMin),
        yMax: Math.max(existing.yMax, bounds.yMax),
        xMin: Math.min(existing.xMin, bounds.xMin),
        xMax: Math.max(existing.xMax, bounds.xMax),
      };
    } else {
      bucket.push(bounds);
    }
  }

  const areaById = new Map<number, AreaNode>();
  for (const area of areas) {
    areaById.set(area.id, { id: area.id, mapId: area.mapId, parentAreaId: area.parentAreaId });
  }

  const floorCountByMap = new Map<number, number>();
  for (const mapEntry of maps.values()) {
    if (mapEntry.instanceType === 0) continue;
    const floors = floorsByMap.get(mapEntry.id);
    if (floors && floors.length > 0) floorCountByMap.set(mapEntry.id, floors.length);
  }

  return {
    areas,
    maps,
    projection: { areaById, mapById: maps, wmaByMap, wmaByArea, floorsByMap },
    nameEnByArea,
    floorCountByMap,
    wmaBoundsById,
    wmaIdsByArea,
  };
}

export async function extractZones(dbcSource: DbcSource): Promise<ZoneExtractionResult> {
  const [areaTable, map, worldMapArea, dungeonMap] = await Promise.all([
    dbcSource.open(AREA_TABLE_LAYOUT),
    dbcSource.open(MAP_LAYOUT),
    dbcSource.open(WORLD_MAP_AREA_LAYOUT),
    dbcSource.open(DUNGEON_MAP_LAYOUT),
  ]);

  const tables = parseZoneTables(areaTable, map, worldMapArea, dungeonMap);
  const dbcFingerprint = [
    `AT:${areaTable.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
    `MP:${map.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
    `WMA:${worldMapArea.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
    `DM:${dungeonMap.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
  ].join(',');
  const totalSourceCount = areaTable.table.rowCount;

  return {
    tables,
    dbcFingerprint,
    sourceAnchor: `areatable:count=${totalSourceCount}`,
    totalSourceCount,
  };
}

/** 供 NPC / 物体管道投影刷新点：读取四个世界 DBC 并构建投影器（不参与指纹与锚点） */
export async function extractZoneProjector(dbcSource: DbcSource): Promise<ZoneProjector> {
  const { tables } = await extractZones(dbcSource);
  return createZoneProjector(tables.projection);
}

interface ZoneCreatureLevelDbRow extends RowDataPacket {
  zone_id: number;
  min_level: number;
  max_level: number;
  spawn_count: number;
}

/**
 * 不参与等级区间的生物（由 SQL 过滤，分位数在 parsers/zone-levels.ts 计算）：
 * - 未知 / 小动物 / 未指定 / 图腾 / 非战斗宠物 / 气体云（CreatureType 0 / 8 / 10–13），多为 1 级；
 * - 任何 npc_flags（商人 / 任务 / 训练师 / 飞行员等服务型 NPC 的等级不反映区域难度）；
 * - 列表不可见行与 min_level = 0 的行。
 */
export async function extractZoneCreatureLevels(
  wowDb: WowDbClient,
): Promise<ZoneCreatureLevelRow[]> {
  const rows = await wowDb.query<ZoneCreatureLevelDbRow>(
    `SELECT s.zone_id, c.min_level, c.max_level, COUNT(*) AS spawn_count
     FROM wowdb_spawns s
     JOIN wowdb_creatures c ON c.id = s.entity_id AND s.entity_type = 'creature'
     WHERE s.zone_id IS NOT NULL AND c.min_level > 0 AND c.npc_flags = 0
       AND (c.cu_flags & ?) = 0 AND c.creature_type NOT IN (0, 8, 10, 11, 12, 13)
     GROUP BY s.zone_id, c.id, c.min_level, c.max_level`,
    [CU_FLAGS.EXCLUDE_FOR_LISTVIEW],
  );

  return rows.map((row) => ({
    zoneId: Number(row.zone_id),
    minLevel: Number(row.min_level),
    maxLevel: Number(row.max_level),
    spawnCount: Number(row.spawn_count),
  }));
}
