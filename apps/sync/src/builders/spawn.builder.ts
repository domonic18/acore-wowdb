import type { SpawnsTable } from '@acore-wowdb/db';

import type { RawSpawnFields } from '../extractors/spawn.extractor.js';

export type SpawnRecord = Omit<SpawnsTable, 'id'>;

export interface SpawnBuildResult {
  readonly records: SpawnRecord[];
  /** 实体 → 其刷新点中出现最多的 zoneId（仅统计 zoneId > 0），用于回填 wowdb_creatures.zone_id */
  readonly zoneIdByEntityId: ReadonlyMap<number, number>;
  readonly entityIdsWithSpawn: ReadonlySet<number>;
}

const MAX_ZONE_ID = 65535;

function toRecord(row: RawSpawnFields, entityId: number): SpawnRecord {
  return {
    entity_type: 'creature',
    entity_id: entityId,
    guid: Math.max(0, row.guid),
    map_id: Math.max(0, row.map),
    zone_id: row.zoneId > 0 ? Math.min(MAX_ZONE_ID, row.zoneId) : null,
    // 坐标投影与楼层解析为后续迭代，本轮恒为 NULL / 0
    floor: 0,
    area_x: null,
    area_y: null,
    world_x: Number(row.position_x),
    world_y: Number(row.position_y),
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
 * 展开 `creature.id1 / id2 / id3` 为刷新点行，并过滤到本次构建的 creature 集合。
 * 纯函数：零数据库 / 文件 I/O。
 */
export function buildSpawnRecords(
  rows: readonly RawSpawnFields[],
  validEntityIds: ReadonlySet<number>,
): SpawnBuildResult {
  const records: SpawnRecord[] = [];
  const zoneCounts = new Map<number, Map<number, number>>();
  const entityIdsWithSpawn = new Set<number>();

  for (const row of rows) {
    // 本服 creature 有 193 行 id2 = id1（同 guid 刷两只同 entry），(entity_type, entity_id, guid) 唯一键下只算一个刷新点
    const entityIds = new Set([row.id1, row.id2, row.id3]);
    for (const entityId of entityIds) {
      if (entityId <= 0 || !validEntityIds.has(entityId)) continue;
      records.push(toRecord(row, entityId));
      entityIdsWithSpawn.add(entityId);
      if (row.zoneId > 0) {
        const counts = zoneCounts.get(entityId) ?? new Map<number, number>();
        counts.set(row.zoneId, (counts.get(row.zoneId) ?? 0) + 1);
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
