import { describe, expect, it } from 'vitest';

import type { RawSpawnFields } from '../extractors/spawn.extractor.js';
import { buildSpawnRecords } from './spawn.builder.js';

function makeRow(overrides: Partial<RawSpawnFields> = {}): RawSpawnFields {
  return {
    guid: 100,
    id1: 30641,
    id2: 0,
    id3: 0,
    map: 571,
    zoneId: 4197,
    spawnMask: 1,
    phaseMask: 1,
    position_x: -8949.95,
    position_y: -132.493,
    position_z: 83.5312,
    spawntimesecs: 300,
    ...overrides,
  };
}

describe('buildSpawnRecords', () => {
  it('当 id2 / id3 有效时应展开为多条刷新点', () => {
    const { records } = buildSpawnRecords(
      [makeRow({ id2: 30642, id3: 30643 })],
      new Set([30641, 30642, 30643]),
    );
    expect(records.map((record) => record.entity_id)).toEqual([30641, 30642, 30643]);
    expect(records.every((record) => record.guid === 100)).toBe(true);
  });

  it('当 id2 / id3 为 0 时不应生成刷新点', () => {
    const { records } = buildSpawnRecords([makeRow()], new Set([30641]));
    expect(records).toHaveLength(1);
  });

  it('当 id2 / id3 与 id1 相同时同一 guid 只应生成一条刷新点', () => {
    const { records, zoneIdByEntityId } = buildSpawnRecords(
      [makeRow({ id2: 30641, id3: 30641 })],
      new Set([30641]),
    );
    expect(records).toHaveLength(1);
    expect(records[0]?.entity_id).toBe(30641);
    expect(zoneIdByEntityId.get(30641)).toBe(4197);
  });

  it('当实体不在本次构建集合内时应过滤', () => {
    const { records, entityIdsWithSpawn } = buildSpawnRecords(
      [makeRow({ id1: 99999, id2: 30641 })],
      new Set([30641]),
    );
    expect(records).toHaveLength(1);
    expect(records[0]?.entity_id).toBe(30641);
    expect([...entityIdsWithSpawn]).toEqual([30641]);
  });

  it('当 zoneId 为 0 时应写 null 且不参与众数统计', () => {
    const { records, zoneIdByEntityId } = buildSpawnRecords(
      [makeRow({ zoneId: 0 }), makeRow({ guid: 101, zoneId: 4197 })],
      new Set([30641]),
    );
    expect(records[0]?.zone_id).toBeNull();
    expect(records[1]?.zone_id).toBe(4197);
    expect(zoneIdByEntityId.get(30641)).toBe(4197);
  });

  it('当多个区域出现次数并列时应取 zoneId 较小者', () => {
    const { zoneIdByEntityId } = buildSpawnRecords(
      [makeRow({ guid: 1, zoneId: 4395 }), makeRow({ guid: 2, zoneId: 4197 })],
      new Set([30641]),
    );
    expect(zoneIdByEntityId.get(30641)).toBe(4197);
  });

  it('当区域出现次数不等时应取众数', () => {
    const { zoneIdByEntityId } = buildSpawnRecords(
      [
        makeRow({ guid: 1, zoneId: 4395 }),
        makeRow({ guid: 2, zoneId: 4395 }),
        makeRow({ guid: 3, zoneId: 4197 }),
      ],
      new Set([30641]),
    );
    expect(zoneIdByEntityId.get(30641)).toBe(4395);
  });

  it('当输出刷新点时应保留坐标并把投影与楼层留空', () => {
    const { records } = buildSpawnRecords([makeRow()], new Set([30641]));
    expect(records[0]).toEqual({
      entity_type: 'creature',
      entity_id: 30641,
      guid: 100,
      map_id: 571,
      zone_id: 4197,
      floor: 0,
      area_x: null,
      area_y: null,
      world_x: -8949.95,
      world_y: -132.493,
      world_z: 83.5312,
      respawn_sec: 300,
      spawn_mask: 1,
      phase_mask: 1,
    });
  });
});
