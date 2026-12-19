import { describe, expect, it } from 'vitest';

import type { RawSpawnFields } from '../extractors/spawn.extractor.js';
import { createZoneProjector, type ZoneProjectionTables } from '../parsers/zone-projection.js';
import { buildSpawnRecords, type SpawnBuildOptions } from './spawn.builder.js';

function makeRow(overrides: Partial<RawSpawnFields> = {}): RawSpawnFields {
  return {
    guid: 100,
    id1: 30641,
    id2: 0,
    id3: 0,
    map: 571,
    zoneId: 4197,
    areaId: 0,
    spawnMask: 1,
    phaseMask: 1,
    position_x: -8949.95,
    position_y: -132.493,
    position_z: 83.5312,
    spawntimesecs: 300,
    ...overrides,
  };
}

const CREATURE: SpawnBuildOptions = { entityType: 'creature' };

const elwynn = { areaId: 12, yMin: -1935.4, yMax: 1535.4, xMin: -10254.2, xMax: -7939.6 };
const stormwind = { areaId: 1519, yMin: -14.6, yMax: 1722.9, xMin: -9154.2, xMax: -7995.8 };
const naxxFloor1 = { floor: 1, yMin: -3734.1, yMax: -2640.3, xMin: 2886.6, xMax: 3615.8 };

function makeProjector(): ZoneProjectionTables {
  const areaById = new Map([
    [12, { id: 12, mapId: 0, parentAreaId: 0 }],
    [1519, { id: 1519, mapId: 0, parentAreaId: 0 }],
    [3456, { id: 3456, mapId: 533, parentAreaId: 0 }],
  ]);
  const mapById = new Map([
    [0, { id: 0, instanceType: 0, areaTableId: 0 }],
    [533, { id: 533, instanceType: 2, areaTableId: 3456 }],
  ]);
  return {
    areaById,
    mapById,
    wmaByMap: new Map([[0, [elwynn, stormwind]]]),
    wmaByArea: new Map([
      [12, elwynn],
      [1519, stormwind],
    ]),
    floorsByMap: new Map([[533, [naxxFloor1]]]),
  };
}

describe('buildSpawnRecords', () => {
  it('当 id2 / id3 有效时应展开为多条刷新点', () => {
    const { records } = buildSpawnRecords(
      [makeRow({ id2: 30642, id3: 30643 })],
      new Set([30641, 30642, 30643]),
      CREATURE,
    );
    expect(records.map((record) => record.entity_id)).toEqual([30641, 30642, 30643]);
    expect(records.every((record) => record.guid === 100)).toBe(true);
  });

  it('当 id2 / id3 为 0 时不应生成刷新点', () => {
    const { records } = buildSpawnRecords([makeRow()], new Set([30641]), CREATURE);
    expect(records).toHaveLength(1);
  });

  it('当 id2 / id3 与 id1 相同时同一 guid 只应生成一条刷新点', () => {
    const { records, zoneIdByEntityId } = buildSpawnRecords(
      [makeRow({ id2: 30641, id3: 30641 })],
      new Set([30641]),
      CREATURE,
    );
    expect(records).toHaveLength(1);
    expect(records[0]?.entity_id).toBe(30641);
    expect(zoneIdByEntityId.get(30641)).toBe(4197);
  });

  it('当实体不在本次构建集合内时应过滤', () => {
    const { records, entityIdsWithSpawn } = buildSpawnRecords(
      [makeRow({ id1: 99999, id2: 30641 })],
      new Set([30641]),
      CREATURE,
    );
    expect(records).toHaveLength(1);
    expect(records[0]?.entity_id).toBe(30641);
    expect([...entityIdsWithSpawn]).toEqual([30641]);
  });

  it('当 zoneId 为 0 时应写 null 且不参与众数统计', () => {
    const { records, zoneIdByEntityId } = buildSpawnRecords(
      [makeRow({ zoneId: 0 }), makeRow({ guid: 101, zoneId: 4197 })],
      new Set([30641]),
      CREATURE,
    );
    expect(records[0]?.zone_id).toBeNull();
    expect(records[1]?.zone_id).toBe(4197);
    expect(zoneIdByEntityId.get(30641)).toBe(4197);
  });

  it('当多个区域出现次数并列时应取 zoneId 较小者', () => {
    const { zoneIdByEntityId } = buildSpawnRecords(
      [makeRow({ guid: 1, zoneId: 4395 }), makeRow({ guid: 2, zoneId: 4197 })],
      new Set([30641]),
      CREATURE,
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
      CREATURE,
    );
    expect(zoneIdByEntityId.get(30641)).toBe(4395);
  });

  it('当输出刷新点时应保留坐标并把投影与楼层留空', () => {
    const { records } = buildSpawnRecords([makeRow()], new Set([30641]), CREATURE);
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

  it('当刷新时间为负数时应写 null 且掩码 / 坐标越界值应钳制', () => {
    const { records } = buildSpawnRecords(
      [
        makeRow({
          spawntimesecs: -1,
          spawnMask: -1,
          map: -5,
          position_x: '12.5' as unknown as number,
        }),
      ],
      new Set([30641]),
      CREATURE,
    );
    expect(records[0]).toMatchObject({
      respawn_sec: null,
      spawn_mask: 0,
      map_id: 0,
      world_x: 12.5,
    });
  });

  it('当物体刷新点时（抽取器已把 id 写入 id1）应生成 entity_type = gameobject 的单行', () => {
    const { records } = buildSpawnRecords(
      [makeRow({ id1: 1731, id2: 0, id3: 0 })],
      new Set([1731]),
      { entityType: 'gameobject' },
    );
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ entity_type: 'gameobject', entity_id: 1731 });
  });
});

describe('buildSpawnRecords · 区域投影', () => {
  const projector = createZoneProjector(makeProjector());
  const PROJECTED: SpawnBuildOptions = { entityType: 'creature', projector };

  it('当命中世界地图贴图行时应取最具体区域并换算贴图坐标', () => {
    const { records, zoneIdByEntityId } = buildSpawnRecords(
      [makeRow({ map: 0, zoneId: 0, position_x: -8900, position_y: 600 })],
      new Set([30641]),
      PROJECTED,
    );
    expect(records[0]).toMatchObject({ zone_id: 1519, floor: 0, area_x: 64.627, area_y: 78.056 });
    expect(zoneIdByEntityId.get(30641)).toBe(1519);
  });

  it('当实例地图命中楼层时应取 Map.AreaTableID 与楼层号', () => {
    const { records } = buildSpawnRecords(
      [makeRow({ map: 533, zoneId: 0, position_x: 3000, position_y: -3000 })],
      new Set([30641]),
      PROJECTED,
    );
    expect(records[0]).toMatchObject({ zone_id: 3456, floor: 1, area_x: 32.885 });
  });

  it('当投影无结果时应回落到源表 zoneId 且贴图坐标为空', () => {
    const { records } = buildSpawnRecords(
      [makeRow({ map: 571, zoneId: 0, position_x: 100000, position_y: 100000 })],
      new Set([30641]),
      PROJECTED,
    );
    expect(records[0]).toMatchObject({ zone_id: null, floor: 0, area_x: null, area_y: null });
  });

  it('当投影无结果但源表有 zoneId 时应保留源表值', () => {
    const { records } = buildSpawnRecords(
      [makeRow({ map: 571, zoneId: 4197, position_x: 100000, position_y: 100000 })],
      new Set([30641]),
      PROJECTED,
    );
    expect(records[0]?.zone_id).toBe(4197);
  });
});
