import { describe, expect, it } from 'vitest';

import { encodeWdbc, type WdbcCellInput } from '../../tests/helpers/wdbc-builder.js';
import type { WorldMapAreaBounds } from '../parsers/zone-projection.js';
import {
  AREA_TABLE_LAYOUT,
  DUNGEON_MAP_LAYOUT,
  MAP_LAYOUT,
  WORLD_MAP_AREA_LAYOUT,
} from './dbc/layouts.js';
import { InMemoryDbcSource, openDbcBuffer } from './dbc/dbc-source.js';
import { extractZones, parseZoneTables } from './zone.extractor.js';

/** locstring 展开：16 个 locale 字段 + mask，仅 zhCN（index 4）有值 */
function locstring(zhCn: string, enUs = ''): WdbcCellInput[] {
  return [enUs, '', '', '', zhCn, ...Array.from({ length: 11 }, () => ''), 16712190];
}

function areaRow(
  id: number,
  mapId: number,
  parentAreaId: number,
  nameZh: string,
  overrides: Partial<Record<string, number>> = {},
): WdbcCellInput[] {
  const row: WdbcCellInput[] = [
    overrides.id ?? id,
    overrides.continentId ?? mapId,
    overrides.parentAreaId ?? parentAreaId,
    overrides.areaBit ?? 1234,
    overrides.flags ?? 0,
    0,
    overrides.ambienceId ?? 0,
    overrides.zoneMusic ?? 0,
    overrides.introSound ?? 0,
    overrides.explorationLevel ?? 0,
    { int32: overrides.areaLevel ?? -1 },
    ...locstring(nameZh),
    overrides.factionGroupMask ?? 0,
    0,
    0,
    0,
    0,
    { float: overrides.minElevation ?? 0 },
    { float: 0 },
    0,
  ];
  expect(row).toHaveLength(AREA_TABLE_LAYOUT.fieldCount);
  return row;
}

function mapRow(
  id: number,
  overrides: Partial<Record<string, number | string>> = {},
): WdbcCellInput[] {
  const num = (key: string, fallback: number): number =>
    typeof overrides[key] === 'number' ? (overrides[key] as number) : fallback;
  const row: WdbcCellInput[] = [
    id,
    typeof overrides.directory === 'string' ? overrides.directory : '',
    num('instanceType', 0),
    0,
    0,
    ...locstring(typeof overrides.mapNameZh === 'string' ? overrides.mapNameZh : ''),
    num('areaTableId', 0),
    ...locstring(''),
    ...locstring(''),
    0,
    { float: 0 },
    { int32: num('entranceMap', -1) },
    { float: num('entranceX', 0) },
    { float: num('entranceY', 0) },
    { int32: -1 },
    num('expansion', 0),
    0,
    num('maxPlayers', 0),
  ];
  expect(row).toHaveLength(MAP_LAYOUT.fieldCount);
  return row;
}

const AREA_TABLE = encodeWdbc([
  areaRow(12, 0, 0, '艾尔文森林', { areaLevel: 10, factionGroupMask: 2, zoneMusic: 7 }),
  areaRow(429, 0, 12, '水晶湖', { areaBit: -1 }),
  areaRow(1519, 0, 0, '暴风城', { explorationLevel: 5 }),
  areaRow(3456, 533, 0, '纳克萨玛斯'),
  areaRow(4395, 571, 0, '达拉然'),
]);

const MAP = encodeWdbc([
  mapRow(0, { directory: 'Azeroth', mapNameZh: '东部王国' }),
  mapRow(533, {
    directory: 'StratholmeRaid',
    mapNameZh: '纳克萨玛斯',
    instanceType: 2,
    areaTableId: 3456,
    entranceMap: 0,
    entranceX: 2280.5,
    entranceY: 5300.25,
    expansion: 2,
    maxPlayers: 40,
  }),
  mapRow(571, { directory: 'Northrend', mapNameZh: '诺森德', expansion: 2 }),
]);

const WORLD_MAP_AREA = encodeWdbc([
  [
    30,
    0,
    12,
    'Elwynn',
    { float: 1535.4 },
    { float: -1935.4 },
    { float: -7939.6 },
    { float: -10254.2 },
    0,
    0,
    0,
  ],
  [
    301,
    0,
    1519,
    'Stormwind',
    { float: 1722.9 },
    { float: -14.6 },
    { float: -7995.8 },
    { float: -9154.2 },
    0,
    0,
    0,
  ],
  [504, 571, 4395, 'Dalaran', 0, 0, 0, 0, 0, 0, 0],
]);

const DUNGEON_MAP = encodeWdbc([
  [56, 533, 1, { float: -3734.1 }, { float: -2640.3 }, { float: 2886.6 }, { float: 3615.8 }, 0],
  [60, 533, 5, { float: -4400.1 }, { float: -2330.3 }, { float: 2311.3 }, { float: 3691.2 }, 0],
  [99, 533, 7, 0, 0, 0, 0, 0],
]);

function makeSource(): InMemoryDbcSource {
  return new InMemoryDbcSource({
    AreaTable: AREA_TABLE,
    Map: MAP,
    WorldMapArea: WORLD_MAP_AREA,
    DungeonMap: DUNGEON_MAP,
  });
}

function parseFixture() {
  return parseZoneTables(
    openDbcBuffer(AREA_TABLE_LAYOUT, AREA_TABLE),
    openDbcBuffer(MAP_LAYOUT, MAP),
    openDbcBuffer(WORLD_MAP_AREA_LAYOUT, WORLD_MAP_AREA),
    openDbcBuffer(DUNGEON_MAP_LAYOUT, DUNGEON_MAP),
  );
}

describe('parseZoneTables', () => {
  it('当解析 AreaTable 时应取 zhCN 名、int32 的 AreaBit / AreaLevel 与掩码', () => {
    const { areas } = parseFixture();
    expect(areas.map((area) => area.id)).toEqual([12, 429, 1519, 3456, 4395]);
    expect(areas[0]).toMatchObject({
      id: 12,
      mapId: 0,
      parentAreaId: 0,
      nameZh: '艾尔文森林',
      areaBit: 1234,
      areaLevel: 10,
      factionGroupMask: 2,
      zoneMusic: 7,
    });
    expect(areas[1]).toMatchObject({ parentAreaId: 12, areaBit: -1, areaLevel: -1 });
    expect(areas[2]?.explorationLevel).toBe(5);
  });

  it('当解析 Map 时应取目录 / zhCN 名 / 入口 / 资料片 / 人数上限', () => {
    const { maps, projection } = parseFixture();
    expect(maps.size).toBe(3);
    expect(maps.get(533)).toEqual({
      id: 533,
      instanceType: 2,
      areaTableId: 3456,
      directory: 'StratholmeRaid',
      mapNameZh: '纳克萨玛斯',
      entranceMap: 0,
      entranceX: 2280.5,
      entranceY: 5300.25,
      expansion: 2,
      maxPlayers: 40,
    });
    expect(maps.get(0)).toMatchObject({ instanceType: 0, entranceMap: -1, mapNameZh: '东部王国' });
    // 投影器复用同一张 Map 表
    expect(projection.mapById).toBe(maps);
  });

  it('当解析 WorldMapArea 时应换算为 yMin/yMax/xMin/xMax、取 enUS 名并剔除零界行', () => {
    const { projection, nameEnByArea } = parseFixture();
    // float32 存储有精度损耗，按一位小数比对
    const round = (bounds: WorldMapAreaBounds) => ({
      areaId: bounds.areaId,
      yMin: Number(bounds.yMin.toFixed(1)),
      yMax: Number(bounds.yMax.toFixed(1)),
      xMin: Number(bounds.xMin.toFixed(1)),
      xMax: Number(bounds.xMax.toFixed(1)),
    });
    expect(projection.wmaByMap.get(0)?.map(round)).toEqual([
      { areaId: 12, yMin: -1935.4, yMax: 1535.4, xMin: -10254.2, xMax: -7939.6 },
      { areaId: 1519, yMin: -14.6, yMax: 1722.9, xMin: -9154.2, xMax: -7995.8 },
    ]);
    expect(projection.wmaByArea.has(4395)).toBe(false);
    expect(nameEnByArea.get(12)).toBe('Elwynn');
    expect(nameEnByArea.get(3456)).toBeUndefined();
  });

  it('当解析 DungeonMap 时应按先小后大换算并剔除零界行', () => {
    const { projection } = parseFixture();
    const floors = projection.floorsByMap.get(533) ?? [];
    expect(
      floors.map((f) => [
        f.floor,
        f.yMin.toFixed(1),
        f.yMax.toFixed(1),
        f.xMin.toFixed(1),
        f.xMax.toFixed(1),
      ]),
    ).toEqual([
      [1, '-3734.1', '-2640.3', '2886.6', '3615.8'],
      [5, '-4400.1', '-2330.3', '2311.3', '3691.2'],
    ]);
  });

  it('当统计楼层时应只计实例地图去重后的非零楼层数', () => {
    const { floorCountByMap } = parseFixture();
    expect(floorCountByMap.get(533)).toBe(2);
    expect(floorCountByMap.has(0)).toBe(false);
    expect(floorCountByMap.has(571)).toBe(false);
  });

  it('当记录 WMA 行 ID 索引时应按区域聚合且剔除零界行', () => {
    const { wmaBoundsById, wmaIdsByArea } = parseFixture();
    expect([...(wmaIdsByArea.get(12) ?? [])]).toEqual([30]);
    expect([...(wmaIdsByArea.get(1519) ?? [])]).toEqual([301]);
    expect(wmaIdsByArea.has(4395)).toBe(false);
    expect(wmaBoundsById.get(30)?.areaId).toBe(12);
    expect(wmaBoundsById.has(504)).toBe(false);
  });

  it('当构建 areaById 时应与 areas 行数一致', () => {
    const { areas, projection } = parseFixture();
    expect(projection.areaById.size).toBe(areas.length);
    expect(projection.areaById.get(429)).toEqual({ id: 429, mapId: 0, parentAreaId: 12 });
  });
});

describe('extractZones', () => {
  it('当四个 DBC 齐全时应产出指纹、锚点与 AreaTable 行数', async () => {
    const result = await extractZones(makeSource());
    expect(result.tables.areas).toHaveLength(5);
    expect(result.totalSourceCount).toBe(5);
    expect(result.sourceAnchor).toBe('areatable:count=5');
    expect(result.dbcFingerprint).toMatch(
      /^AT:[0-9a-f]{10},MP:[0-9a-f]{10},WMA:[0-9a-f]{10},DM:[0-9a-f]{10}$/,
    );
    expect(result.dbcFingerprint.length).toBeLessThanOrEqual(64);
  });

  it('当任一 DBC 缺失时应拒绝', async () => {
    const source = new InMemoryDbcSource({ AreaTable: AREA_TABLE, Map: MAP });
    await expect(extractZones(source)).rejects.toThrow(/WorldMapArea\.dbc/);
  });
});
