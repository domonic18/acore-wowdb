import type { SpawnsTable } from '@acore-wowdb/db';

import type { RawSpawnFields } from '../extractors/spawn.extractor.js';
import type { ZoneProjector } from '../parsers/zone-projection.js';

export type SpawnRecord = Omit<SpawnsTable, 'id'>;
export type SpawnEntityType = SpawnsTable['entity_type'];

export interface SpawnBuildOptions {
  readonly entityType: SpawnEntityType;
  /**
   * 世界坐标 → 区域 / 楼层 / 贴图坐标 的投影器；缺省时 zone_id 回落到源表 zoneId、
   * 楼层与贴图坐标恒为 0 / NULL（供未接入投影的管道与单测使用）。
   */
  readonly projector?: ZoneProjector;
}

export interface SpawnBuildResult {
  readonly records: SpawnRecord[];
  /** 实体 → 其刷新点中出现最多的 zoneId（仅统计 zoneId 非空），用于回填实体宽表的 zone_id */
  readonly zoneIdByEntityId: ReadonlyMap<number, number>;
  readonly entityIdsWithSpawn: ReadonlySet<number>;
}

const MAX_ZONE_ID = 65535;

function toRecord(
  row: RawSpawnFields,
  entityId: number,
  entityType: SpawnEntityType,
  projector: ZoneProjector | undefined,
): SpawnRecord {
  const worldX = Number(row.position_x);
  const worldY = Number(row.position_y);
  const location = projector?.({
    mapId: Math.max(0, row.map),
    x: worldX,
    y: worldY,
    srcZoneId: row.zoneId,
    srcAreaId: row.areaId,
  });
  return {
    entity_type: entityType,
    entity_id: entityId,
    guid: Math.max(0, row.guid),
    map_id: Math.max(0, row.map),
    zone_id: location?.zoneId ?? (row.zoneId > 0 ? Math.min(MAX_ZONE_ID, row.zoneId) : null),
    floor: location?.floor ?? 0,
    area_x: location?.areaX ?? null,
    area_y: location?.areaY ?? null,
    world_x: worldX,
    world_y: worldY,
    world_z: Number(row.position_z),
    respawn_sec: row.spawntimesecs >= 0 ? Math.trunc(row.spawntimesecs) : null,
    spawn_mask: Math.max(0, row.spawnMask),
    phase_mask: Math.max(0, row.phaseMask),
  };
}

/** 众数：出现次数最多者，并列时取 zoneId 较小者以保证结果确定 */
function pickMode(counts: ReadonlyMap<number, number>): number | null {
  let best: number | null = null;
  let bestCount = 0;
  for (const [zoneId, count] of counts) {
    if (count > bestCount || (count === bestCount && best !== null && zoneId < best)) {
      best = zoneId;
      bestCount = count;
    }
  }
  return best;
}

/**
 * 展开 `id1 / id2 / id3`（gameobject 只有 id1）为刷新点行，并过滤到本次构建的实体集合。
 * 纯函数：零数据库 / 文件 I/O。
 */
export function buildSpawnRecords(
  rows: readonly RawSpawnFields[],
  validEntityIds: ReadonlySet<number>,
  options: SpawnBuildOptions,
): SpawnBuildResult {
  const { entityType, projector } = options;
  const records: SpawnRecord[] = [];
  const zoneCounts = new Map<number, Map<number, number>>();
  const entityIdsWithSpawn = new Set<number>();

  for (const row of rows) {
    // 本服 creature 有 193 行 id2 = id1（同 guid 刷两只同 entry），(entity_type, entity_id, guid) 唯一键下只算一个刷新点
    const entityIds = new Set([row.id1, row.id2, row.id3]);
    for (const entityId of entityIds) {
      if (entityId <= 0 || !validEntityIds.has(entityId)) continue;
      const record = toRecord(row, entityId, entityType, projector);
      records.push(record);
      entityIdsWithSpawn.add(entityId);
      if (record.zone_id !== null) {
        const counts = zoneCounts.get(entityId) ?? new Map<number, number>();
        counts.set(record.zone_id, (counts.get(record.zone_id) ?? 0) + 1);
        zoneCounts.set(entityId, counts);
      }
    }
  }

  const zoneIdByEntityId = new Map<number, number>();
  for (const [entityId, counts] of zoneCounts) {
    const mode = pickMode(counts);
    if (mode !== null) zoneIdByEntityId.set(entityId, mode);
  }

  return { records, zoneIdByEntityId, entityIdsWithSpawn };
}
