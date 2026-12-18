/**
 * 刷新点世界坐标 → 区域 / 楼层 / 区域贴图坐标 的纯函数投影器。
 *
 * 规则（3.3.5a 客户端口径）：
 * - 实例地图（InstanceType ≠ 0）：区域 = Map.AreaTableID，缺失时取该地图下 ParentAreaID = 0 的首个区域；
 *   楼层按 DungeonMap.dbc 各楼层的游戏坐标包围盒匹配（Floor 从 1 起，未命中为 0）。
 * - 大陆地图：取 WorldMapArea.dbc 中包含该点且面积最小的区域行（零界行无贴图、不参与），
 *   区域即该行的 AreaID（城市等自带贴图的区域嵌套在外层区域矩形内，最小面积保证取到最具体者）。
 * - 以上均未命中时回落到 creature / gameobject 表自带的 zoneId / areaId，上溯到顶级区域，
 *   贴图坐标按该顶级区域自身的 WMA 行换算（无则 NULL）；运输船 / 地铁等无区域贴图返回 null。
 * - 贴图坐标（0 = 左 / 上）：areaX = (Ymax − y) / (Ymax − Ymin) × 100，areaY = (Xmax − x) / (Xmax − Xmin) × 100；
 *   DungeonMap 与 WMA 是否同向需在交互地图（M2）渲染时再核对。
 */

export interface AreaNode {
  readonly id: number;
  readonly mapId: number;
  readonly parentAreaId: number;
}

export interface MapNode {
  readonly id: number;
  /** Map.dbc InstanceType：0 大陆 / 1 副本 / 2 团队副本 / 3 战场 / 4 竞技场 */
  readonly instanceType: number;
  /** Map.dbc AreaTableID */
  readonly areaTableId: number;
}

export interface WorldMapAreaBounds {
  readonly areaId: number;
  readonly yMin: number;
  readonly yMax: number;
  readonly xMin: number;
  readonly xMax: number;
}

export interface DungeonFloorBounds {
  readonly floor: number;
  readonly yMin: number;
  readonly yMax: number;
  readonly xMin: number;
  readonly xMax: number;
}

export interface ZoneProjectionTables {
  readonly areaById: ReadonlyMap<number, AreaNode>;
  readonly mapById: ReadonlyMap<number, MapNode>;
  /** 仅含非零界行的 WMA，按 MapID 分组 */
  readonly wmaByMap: ReadonlyMap<number, readonly WorldMapAreaBounds[]>;
  /** 区域 ID → 其自身 WMA 行（回落路径的贴图坐标换算用） */
  readonly wmaByArea: ReadonlyMap<number, WorldMapAreaBounds>;
  readonly floorsByMap: ReadonlyMap<number, readonly DungeonFloorBounds[]>;
}

export interface ZoneProjectionInput {
  readonly mapId: number;
  readonly x: number;
  readonly y: number;
  /** creature / gameobject 表的 zoneId（源数据多数为 0） */
  readonly srcZoneId?: number;
  readonly srcAreaId?: number;
}

export interface SpawnLocation {
  readonly zoneId: number;
  /** 0 表示未知楼层 */
  readonly floor: number;
  readonly areaX: number | null;
  readonly areaY: number | null;
}

export type ZoneProjector = (input: ZoneProjectionInput) => SpawnLocation | null;

export interface AreaXY {
  readonly areaX: number | null;
  readonly areaY: number | null;
}

export interface ProjectAreaOptions {
  /** 超出包围盒的点夹到 0–100（任务 POI 口径）；刷新点投影不夹取，原样落在包围盒外 */
  readonly clamp?: boolean;
}

export function contains(
  bounds: WorldMapAreaBounds | DungeonFloorBounds,
  x: number,
  y: number,
): boolean {
  return y >= bounds.yMin && y <= bounds.yMax && x >= bounds.xMin && x <= bounds.xMax;
}

function area(bounds: WorldMapAreaBounds): number {
  return (bounds.yMax - bounds.yMin) * (bounds.xMax - bounds.xMin);
}

/** 世界坐标 → 区域贴图百分比（0 = 左 / 上）；零界或缺失包围盒返回 null 坐标 */
export function projectToAreaXY(
  bounds: Pick<WorldMapAreaBounds, 'yMin' | 'yMax' | 'xMin' | 'xMax'> | null | undefined,
  x: number,
  y: number,
  options: ProjectAreaOptions = {},
): AreaXY {
  if (!bounds || bounds.yMax === bounds.yMin || bounds.xMax === bounds.xMin) {
    return { areaX: null, areaY: null };
  }
  const clamp = (value: number): number =>
    options.clamp ? Math.min(100, Math.max(0, value)) : value;
  return {
    areaX: clamp(Number((((bounds.yMax - y) / (bounds.yMax - bounds.yMin)) * 100).toFixed(3))),
    areaY: clamp(Number((((bounds.xMax - x) / (bounds.xMax - bounds.xMin)) * 100).toFixed(3))),
  };
}

/** 沿父链上溯到根节点；断链停在最后一个已知节点，成环按已访问集合终止，起点不存在返回 null */
export function walkToRoot<T extends { readonly id: number }>(
  startId: number,
  byId: ReadonlyMap<number, T>,
  parentOf: (node: T) => number | null,
): T | null {
  let node = byId.get(startId);
  if (!node) return null;
  const seen = new Set<number>([node.id]);
  for (;;) {
    const parentId = parentOf(node);
    if (parentId === null) break;
    const parent = byId.get(parentId);
    if (!parent || seen.has(parent.id)) break;
    node = parent;
    seen.add(node.id);
  }
  return node;
}

/** 沿 ParentAreaID 上溯到顶级区域；环路或断链时停在最后一个已知节点 */
export function resolveTopLevelArea(
  areaId: number,
  areaById: ReadonlyMap<number, AreaNode>,
): AreaNode | null {
  return walkToRoot(areaId, areaById, (node) =>
    node.parentAreaId === 0 ? null : node.parentAreaId,
  );
}

function toLocation(
  zoneId: number,
  floor: number,
  bounds: WorldMapAreaBounds | DungeonFloorBounds | undefined,
  x: number,
  y: number,
): SpawnLocation {
  return { zoneId, floor, ...projectToAreaXY(bounds, x, y) };
}

export function createZoneProjector(tables: ZoneProjectionTables): ZoneProjector {
  return (input) => {
    const map = tables.mapById.get(input.mapId);

    if (map && map.instanceType !== 0) {
      let zoneId = map.areaTableId;
      if (!zoneId || !tables.areaById.has(zoneId)) {
        zoneId = 0;
        for (const node of tables.areaById.values()) {
          if (
            node.mapId === map.id &&
            node.parentAreaId === 0 &&
            (zoneId === 0 || node.id < zoneId)
          ) {
            zoneId = node.id;
          }
        }
      }
      if (!zoneId) return null;
      const floors = tables.floorsByMap.get(map.id) ?? [];
      const hit = floors.find((f) => contains(f, input.x, input.y));
      return toLocation(zoneId, hit?.floor ?? 0, hit, input.x, input.y);
    }

    const rows = tables.wmaByMap.get(input.mapId);
    let best: WorldMapAreaBounds | undefined;
    if (rows) {
      for (const row of rows) {
        if (!contains(row, input.x, input.y)) continue;
        if (!best || area(row) < area(best)) best = row;
      }
    }

    if (best) {
      // 命中行本身就是该区域的贴图范围（城市等自带贴图的区域嵌套在外层区域矩形内，取面积最小者），
      // zone_id 取最具体的区域，贴图坐标按其自身换算
      return toLocation(best.areaId, 0, best, input.x, input.y);
    }

    const fallbackAreaId =
      input.srcAreaId && input.srcAreaId > 0 ? input.srcAreaId : (input.srcZoneId ?? 0);
    if (fallbackAreaId > 0 && tables.areaById.has(fallbackAreaId)) {
      const zone = resolveTopLevelArea(fallbackAreaId, tables.areaById);
      if (!zone) return null;
      return toLocation(zone.id, 0, tables.wmaByArea.get(zone.id), input.x, input.y);
    }

    return null;
  };
}
