import type { RowDataPacket } from 'mysql2/promise';

import type { WorldDbClient } from './world-db.js';

export interface RawSpawnFields {
  guid: number;
  /** creature 的 id1 / id2 / id3 展开；gameobject 只有单 id，id2 / id3 恒为 0 */
  id1: number;
  id2: number;
  id3: number;
  map: number;
  zoneId: number;
  areaId: number;
  spawnMask: number;
  phaseMask: number;
  position_x: number;
  position_y: number;
  position_z: number;
  spawntimesecs: number;
}

export type RawSpawnRow = RawSpawnFields & RowDataPacket;

interface AnchorRow extends RowDataPacket {
  cnt: number;
}

export interface ExtractSpawnsOptions {
  /** 抽样模式下只取 id1 不超过该值的刷新点（构建器仍按本次构建的 creature 集合二次过滤） */
  readonly maxCreatureId?: number;
}

export interface SpawnExtractionResult {
  readonly rows: RawSpawnRow[];
  readonly totalSourceCount: number;
  readonly sourceAnchor: string;
}

const CREATURE_SPAWN_COLUMNS = `guid, id1, id2, id3, map, zoneId, areaId, spawnMask, phaseMask,
  position_x, position_y, position_z, spawntimesecs`;

/** `creature` 表的 id1 / id2 / id3 需展开为多条刷新点（同一 guid 复用坐标与刷新参数） */
export async function extractSpawns(
  worldDb: WorldDbClient,
  options: ExtractSpawnsOptions = {},
): Promise<SpawnExtractionResult> {
  const anchorRows = await worldDb.query<AnchorRow>('SELECT COUNT(*) AS cnt FROM creature');
  const totalSourceCount = Number(anchorRows[0]?.cnt ?? 0);
  const sourceAnchor = `creature:count=${totalSourceCount}`;

  const rows =
    options.maxCreatureId === undefined
      ? await worldDb.query<RawSpawnRow>(
          `SELECT ${CREATURE_SPAWN_COLUMNS} FROM creature ORDER BY guid ASC`,
        )
      : await worldDb.query<RawSpawnRow>(
          `SELECT ${CREATURE_SPAWN_COLUMNS} FROM creature WHERE id1 <= ? ORDER BY guid ASC`,
          [options.maxCreatureId],
        );

  return { rows, totalSourceCount, sourceAnchor };
}

export interface ExtractObjectSpawnsOptions {
  /** 抽样模式下只取 id 不超过该值的刷新点（构建器仍按本次构建的 object 集合二次过滤） */
  readonly maxObjectId?: number;
}

/** `gameobject` 每行只有一个 id；映射到 RawSpawnFields.id1 以复用同一构建器 */
export async function extractObjectSpawns(
  worldDb: WorldDbClient,
  options: ExtractObjectSpawnsOptions = {},
): Promise<SpawnExtractionResult> {
  const anchorRows = await worldDb.query<AnchorRow>('SELECT COUNT(*) AS cnt FROM gameobject');
  const totalSourceCount = Number(anchorRows[0]?.cnt ?? 0);
  const sourceAnchor = `gameobject:count=${totalSourceCount}`;

  const columns = `guid, id AS id1, 0 AS id2, 0 AS id3, map, zoneId, areaId, spawnMask, phaseMask,
  position_x, position_y, position_z, spawntimesecs`;
  const rows =
    options.maxObjectId === undefined
      ? await worldDb.query<RawSpawnRow>(`SELECT ${columns} FROM gameobject ORDER BY guid ASC`)
      : await worldDb.query<RawSpawnRow>(
          `SELECT ${columns} FROM gameobject WHERE id <= ? ORDER BY guid ASC`,
          [options.maxObjectId],
        );

  return { rows, totalSourceCount, sourceAnchor };
}
