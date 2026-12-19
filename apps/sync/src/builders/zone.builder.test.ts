import { describe, expect, it } from 'vitest';
import { CU_FLAGS } from '@acore-wowdb/shared';

import { EMPTY_DISABLES, type DisableTables } from '../extractors/disable.extractor.js';
import type { ZoneTables } from '../extractors/zone.extractor.js';
import { buildZoneRecords } from './zone.builder.js';

function makeTables(): ZoneTables {
  const areas = [
    {
      id: 12,
      mapId: 0,
      parentAreaId: 0,
      continentId: 0,
      areaBit: 3,
      explorationLevel: 0,
      areaLevel: 10,
      nameZh: '艾尔文森林',
      factionGroupMask: 2,
      flags: 0,
      ambienceId: 0,
      zoneMusic: 0,
      introSound: 0,
      minElevation: 0,
    },
    {
      id: 429,
      mapId: 0,
      parentAreaId: 12,
      continentId: 0,
      areaBit: 4,
      explorationLevel: 0,
      areaLevel: -1,
      nameZh: '水晶湖',
      factionGroupMask: 0,
      flags: 0,
      ambienceId: 0,
      zoneMusic: 0,
      introSound: 0,
      minElevation: 0,
    },
    {
      id: 3456,
      mapId: 533,
      parentAreaId: 0,
      continentId: 533,
      areaBit: 5,
      explorationLevel: 0,
      areaLevel: -1,
      nameZh: '纳克萨玛斯',
      factionGroupMask: 0,
      flags: 0,
      ambienceId: 0,
      zoneMusic: 0,
      introSound: 0,
      minElevation: 0,
    },
    {
      id: 1579,
      mapId: 0,
      parentAreaId: 0,
      continentId: 0,
      areaBit: 6,
      explorationLevel: 0,
      areaLevel: -1,
      nameZh: 'Unused The Deadmines 002',
      factionGroupMask: 0,
      flags: 0,
      ambienceId: 0,
      zoneMusic: 0,
      introSound: 0,
      minElevation: 0,
    },
  ];
  const areaById = new Map(areas.map((area) => [area.id, area]));
  const maps = new Map([
    [
      0,
      {
        id: 0,
        instanceType: 0,
        areaTableId: 0,
        directory: 'Azeroth',
        mapNameZh: '东部王国',
        entranceMap: -1,
        entranceX: 0,
        entranceY: 0,
        expansion: 0,
        maxPlayers: 0,
      },
    ],
    [
      533,
      {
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
      },
    ],
  ]);
  const elwynnBounds = { areaId: 12, yMin: -1935.4, yMax: 1535.4, xMin: -10254.2, xMax: -7939.6 };
  const wmaByArea = new Map([[12, elwynnBounds]]);
  const naxxFloor = { floor: 1, yMin: -3734.1, yMax: -2640.3, xMin: 2886.6, xMax: 3615.8 };
  return {
    areas,
    maps,
    projection: {
      areaById,
      mapById: maps,
      wmaByMap: new Map([[0, [elwynnBounds]]]),
      wmaByArea,
      floorsByMap: new Map([[533, [naxxFloor]]]),
    },
    nameEnByArea: new Map([[12, 'Elwynn']]),
    floorCountByMap: new Map([[533, 6]]),
    wmaBoundsById: new Map([[30, elwynnBounds]]),
    wmaIdsByArea: new Map([[12, [30]]]),
  };
}

describe('buildZoneRecords', () => {
  it('当无刷新点等级数据时应全部为 0 且每行都带 detail', () => {
    const { records } = buildZoneRecords(makeTables(), new Map(), EMPTY_DISABLES);
    expect(records.map((zone) => zone.id)).toEqual([12, 429, 1579, 3456]);
    expect(records.every((zone) => zone.min_level === 0 && zone.max_level === 0)).toBe(true);
    expect(records[0]?.detail_json).toEqual({
      areaBit: 3,
      explorationLevel: 0,
      areaLevel: 10,
      factionGroupMask: 2,
      flags: 0,
      ambienceId: 0,
      zoneMusic: 0,
      introSound: 0,
      minElevation: 0,
      mapNameZh: '东部王国',
      mapDirectory: 'Azeroth',
      entranceMap: null,
      entranceX: null,
      entranceY: null,
      maxPlayers: 0,
      hasMapTexture: true,
      worldMapAreaIds: [30],
      bounds: { xMin: -10254.2, xMax: -7939.6, yMin: -1935.4, yMax: 1535.4 },
      floorBounds: [],
      disabled: null,
    });
    expect(records.every((zone) => zone.disabled === false)).toBe(true);
  });

  it('当子区域有刷新点时应沿父链汇总等级区间并取并集', () => {
    const ranges = new Map([
      [429, { minLevel: 5, maxLevel: 8 }],
      [12, { minLevel: 1, maxLevel: 12 }],
    ]);
    const { records } = buildZoneRecords(makeTables(), ranges, EMPTY_DISABLES);
    const byId = new Map(records.map((zone) => [zone.id, zone]));
    expect(byId.get(12)).toMatchObject({ min_level: 1, max_level: 12 });
    expect(byId.get(429)).toMatchObject({ min_level: 5, max_level: 8 });
    expect(byId.get(3456)).toMatchObject({ min_level: 0, max_level: 0 });
  });

  it('当区域属于未知地图时不应抛错且按大陆处理', () => {
    const tables = makeTables();
    const orphan = { ...tables.areas[0]!, id: 676, mapId: 150, nameZh: '外域' };
    const { records } = buildZoneRecords(
      { ...tables, areas: [...tables.areas, orphan] },
      new Map(),
      EMPTY_DISABLES,
    );
    const zone = records.find((row) => row.id === 676);
    expect(zone).toMatchObject({
      zone_type: 'outdoor',
      continent_id: 150,
      expansion: 0,
      floor_count: 1,
    });
  });

  it('当区域为实例时应取地图类型、楼层与非空大洲', () => {
    const { records } = buildZoneRecords(makeTables(), new Map(), EMPTY_DISABLES);
    const naxx = records.find((zone) => zone.id === 3456);
    expect(naxx).toMatchObject({
      zone_type: 'raid',
      continent_id: null,
      floor_count: 6,
      expansion: 2,
      parent_zone_id: null,
      name_en: '',
    });
    expect(naxx?.detail_json).toMatchObject({
      entranceMap: 0,
      entranceX: 2280.5,
      maxPlayers: 40,
      worldMapAreaIds: [],
      bounds: null,
      floorBounds: [{ floor: 1, yMin: -3734.1, yMax: -2640.3, xMin: 2886.6, xMax: 3615.8 }],
    });
    expect(records.find((zone) => zone.id === 429)).toMatchObject({
      parent_zone_id: 12,
      continent_id: 0,
      floor_count: 1,
    });
  });

  it('当 zhCN 名为空时应回退为「区域 #id」', () => {
    const tables = makeTables();
    const unnamed = { ...tables.areas[0]!, id: 9999, nameZh: '' };
    const { records, searchIndex } = buildZoneRecords(
      { ...tables, areas: [...tables.areas, unnamed] },
      new Map(),
      EMPTY_DISABLES,
    );
    expect(records.find((zone) => zone.id === 9999)?.name_zh).toBe('区域 #9999');
    expect(searchIndex.find((row) => row.entity_id === 9999)?.name_zh).toBe('区域 #9999');
  });
});

describe('buildZoneRecords · 检索行', () => {
  it('当构建检索行时应与区域行一一对应并带英文名与类型副标题', () => {
    const { records, searchIndex } = buildZoneRecords(makeTables(), new Map(), EMPTY_DISABLES);
    expect(searchIndex).toHaveLength(records.length);
    expect(searchIndex.every((row) => row.entity_type === 'zone')).toBe(true);
    expect(searchIndex.find((row) => row.entity_id === 12)).toMatchObject({
      name_en: 'Elwynn',
      sub_text_zh: '户外区域',
      quality: -1,
      item_level: 0,
      req_level: 0,
      cu_flags: 0,
      popularity: 150,
    });
    expect(searchIndex.find((row) => row.entity_id === 429)).toMatchObject({
      sub_text_zh: '户外区域',
      cu_flags: 0,
      popularity: 0,
    });
    expect(searchIndex.find((row) => row.entity_id === 3456)).toMatchObject({
      sub_text_zh: '团队副本',
      popularity: 100,
    });
  });

  it('当区域为 Unused 占位时应带排除标记且实用度为 0', () => {
    const { searchIndex } = buildZoneRecords(makeTables(), new Map(), EMPTY_DISABLES);
    const unused = searchIndex.find((row) => row.entity_id === 1579);
    expect(unused).toMatchObject({ cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW, popularity: 0 });
  });
});

describe('buildZoneRecords · 运营禁用', () => {
  it('当所属地图在核心 disables 中时应标注禁用并展开难度位，列表与联想仍保留', () => {
    const disables: DisableTables = {
      disabledQuestIds: new Set(),
      disabledMaps: new Map([[533, { mapId: 533, flags: 3, comment: 'Naxxramas' }]]),
      keepOutZones: [],
      missingTables: [],
    };
    const { records, searchIndex } = buildZoneRecords(makeTables(), new Map(), disables);
    const naxx = records.find((zone) => zone.id === 3456);
    expect(naxx?.disabled).toBe(true);
    expect(naxx?.detail_json).toMatchObject({
      disabled: { sources: ['disables'], modes: [1, 2], comment: 'Naxxramas' },
    });
    expect(searchIndex.find((row) => row.entity_id === 3456)?.cu_flags).toBe(0);
    expect(records.find((zone) => zone.id === 12)).toMatchObject({ disabled: false });
  });

  it('当封禁模块两列都命中时应合并来源与去重备注，任一列为 NULL 的行不计', () => {
    const disables: DisableTables = {
      disabledQuestIds: new Set(),
      disabledMaps: new Map([[533, { mapId: 533, flags: 15, comment: '' }]]),
      keepOutZones: [
        { mapId: null, zoneId: 12, comment: 'NULL mapId 永不命中' },
        { mapId: 0, zoneId: null, comment: 'NULL zoneID 永不命中' },
        { mapId: 533, zoneId: 3456, comment: '纳克萨玛斯封禁' },
        { mapId: 533, zoneId: 3456, comment: '纳克萨玛斯封禁' },
        { mapId: 0, zoneId: 12, comment: '艾尔文封禁' },
      ],
      missingTables: [],
    };
    const { records } = buildZoneRecords(makeTables(), new Map(), disables);
    const byId = new Map(records.map((zone) => [zone.id, zone]));
    expect(byId.get(3456)?.detail_json).toMatchObject({
      disabled: {
        sources: ['disables', 'keepout'],
        modes: [1, 2, 3, 4],
        comment: '纳克萨玛斯封禁',
      },
    });
    expect(byId.get(12)?.detail_json).toMatchObject({
      disabled: { sources: ['keepout'], modes: [], comment: '艾尔文封禁' },
    });
    expect(byId.get(429)?.disabled).toBe(false);
  });
});
