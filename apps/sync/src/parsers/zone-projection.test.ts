import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  contains,
  createZoneProjector,
  projectToAreaXY,
  resolveTopLevelArea,
  walkToRoot,
  type AreaNode,
  type DungeonFloorBounds,
  type MapNode,
  type SpawnLocation,
  type WorldMapAreaBounds,
  type ZoneProjectionInput,
  type ZoneProjectionTables,
} from './zone-projection.js';

interface FixtureCase {
  readonly name: string;
  readonly input: ZoneProjectionInput;
  readonly expected: SpawnLocation | null;
}

interface Fixture {
  readonly tables: {
    readonly areas: readonly AreaNode[];
    readonly maps: readonly MapNode[];
    readonly worldMapAreas: readonly (WorldMapAreaBounds & {
      readonly id: number;
      readonly mapId: number;
    })[];
    readonly dungeonFloors: readonly (DungeonFloorBounds & { readonly mapId: number })[];
  };
  readonly cases: readonly FixtureCase[];
}

const FIXTURES = JSON.parse(
  readFileSync(new URL('../../tests/fixtures/zone-projection-cases.json', import.meta.url), 'utf8'),
) as Fixture;

function buildTables(tables: Fixture['tables']): ZoneProjectionTables {
  const areaById = new Map(tables.areas.map((node) => [node.id, node]));
  const wmaByMap = new Map<number, WorldMapAreaBounds[]>();
  const wmaByArea = new Map<number, WorldMapAreaBounds>();
  for (const { id: _id, mapId, ...bounds } of tables.worldMapAreas) {
    if (bounds.yMax === bounds.yMin && bounds.xMax === bounds.xMin) continue;
    const list = wmaByMap.get(mapId) ?? [];
    list.push(bounds);
    wmaByMap.set(mapId, list);
    if (!wmaByArea.has(bounds.areaId)) wmaByArea.set(bounds.areaId, bounds);
  }
  const floorsByMap = new Map<number, DungeonFloorBounds[]>();
  for (const { mapId, ...floor } of tables.dungeonFloors) {
    if (floor.yMax === floor.yMin && floor.xMax === floor.xMin) continue;
    const list = floorsByMap.get(mapId) ?? [];
    list.push(floor);
    floorsByMap.set(mapId, list);
  }
  return {
    areaById,
    mapById: new Map(tables.maps.map((node) => [node.id, node])),
    wmaByMap,
    wmaByArea,
    floorsByMap,
  };
}

describe('createZoneProjector', () => {
  const project = createZoneProjector(buildTables(FIXTURES.tables));

  it.each(FIXTURES.cases.map((c) => [c.name, c] as const))(
    '当%s时应正确投影',
    (_name, { input, expected }) => {
      expect(project(input)).toEqual(expected);
    },
  );

  it('当地图 ID 未知且源表无区域时应返回 null', () => {
    expect(project({ mapId: 12345, x: 0, y: 0 })).toBeNull();
  });
});

describe('resolveTopLevelArea', () => {
  const areaById = new Map<number, AreaNode>([
    [12, { id: 12, mapId: 0, parentAreaId: 0 }],
    [429, { id: 429, mapId: 0, parentAreaId: 12 }],
    [7, { id: 7, mapId: 0, parentAreaId: 999 }],
    [900, { id: 900, mapId: 0, parentAreaId: 901 }],
    [901, { id: 901, mapId: 0, parentAreaId: 900 }],
  ]);

  it.each([
    [12, 12],
    [429, 12],
  ])('当区域 %i 沿 ParentAreaID 上溯时应停在顶级区域 %i', (areaId, expected) => {
    expect(resolveTopLevelArea(areaId, areaById)?.id).toBe(expected);
  });

  it('当父链断链时应停在最后一个已知节点', () => {
    expect(resolveTopLevelArea(7, areaById)?.id).toBe(7);
  });

  it.each([
    [900, 901],
    [901, 900],
  ])('当父链成环时应停在首次重复前的节点（%i → %i）', (areaId, expected) => {
    expect(resolveTopLevelArea(areaId, areaById)?.id).toBe(expected);
  });

  it('当区域不存在时应返回 null', () => {
    expect(resolveTopLevelArea(1, areaById)).toBeNull();
  });
});

describe('projectToAreaXY', () => {
  const bounds = { yMin: -10, yMax: 10, xMin: -20, xMax: 20 };

  it('当点在包围盒内时应按 areaX=(Ymax−y)/(Ymax−Ymin)、areaY=(Xmax−x)/(Xmax−Xmin) 换算百分比', () => {
    expect(projectToAreaXY(bounds, 0, 0)).toEqual({ areaX: 50, areaY: 50 });
  });

  it('当未开启夹取时应保留盒外点的原始比例（可小于 0 或大于 100）', () => {
    expect(projectToAreaXY(bounds, 40, 30)).toEqual({ areaX: -100, areaY: -50 });
    expect(projectToAreaXY(bounds, -40, -30)).toEqual({ areaX: 200, areaY: 150 });
  });

  it('当开启夹取时盒外点应夹到 0–100', () => {
    expect(projectToAreaXY(bounds, 40, 30, { clamp: true })).toEqual({ areaX: 0, areaY: 0 });
    expect(projectToAreaXY(bounds, -40, -30, { clamp: true })).toEqual({
      areaX: 100,
      areaY: 100,
    });
  });

  const degenerateCases: readonly (readonly [
    string,
    {
      readonly yMin: number;
      readonly yMax: number;
      readonly xMin: number;
      readonly xMax: number;
    } | null,
  ])[] = [
    ['缺少包围盒', null],
    ['零高包围盒', { yMin: 1, yMax: 1, xMin: 0, xMax: 10 }],
    ['零宽包围盒', { yMin: 0, yMax: 10, xMin: 1, xMax: 1 }],
  ];

  it.each(degenerateCases)('当%s时应返回 null 坐标', (_label, degenerate) => {
    expect(projectToAreaXY(degenerate, 0, 0)).toEqual({ areaX: null, areaY: null });
  });
});

describe('walkToRoot', () => {
  interface Node {
    readonly id: number;
    readonly parentId: number | null;
  }
  const nodes = new Map<number, Node>([
    [12, { id: 12, parentId: null }],
    [429, { id: 429, parentId: 12 }],
    [5, { id: 5, parentId: 999 }],
    [900, { id: 900, parentId: 901 }],
    [901, { id: 901, parentId: 900 }],
  ]);
  const parentOf = (node: Node): number | null => node.parentId;

  it('当节点为根时应返回自身', () => {
    expect(walkToRoot(12, nodes, parentOf)?.id).toBe(12);
  });

  it('当节点为子孙时应上溯到根', () => {
    expect(walkToRoot(429, nodes, parentOf)?.id).toBe(12);
  });

  it('当父链断链时应停在最后一个已知节点', () => {
    expect(walkToRoot(5, nodes, parentOf)?.id).toBe(5);
  });

  it('当父链成环时应在重复节点处停止而不死循环', () => {
    expect(walkToRoot(900, nodes, parentOf)?.id).toBe(901);
  });

  it('当起点不存在时应返回 null', () => {
    expect(walkToRoot(1, nodes, parentOf)).toBeNull();
  });
});

describe('contains', () => {
  const bounds: WorldMapAreaBounds = { areaId: 1, yMin: -10, yMax: 10, xMin: -20, xMax: 20 };

  it.each([
    [0, 0, true],
    [-20, -10, true],
    [20, 10, true],
    [20.1, 0, false],
    [0, -10.1, false],
  ])('当点 (%i, %i) 时包含判定应为 %s', (x, y, expected) => {
    expect(contains(bounds, x, y)).toBe(expected);
  });
});
