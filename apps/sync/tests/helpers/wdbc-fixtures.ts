import {
  AREA_TABLE_LAYOUT,
  DUNGEON_MAP_LAYOUT,
  ITEM_EXTENDED_COST_LAYOUT,
  LOCK_LAYOUT,
  LOCK_TYPE_LAYOUT,
  MAP_LAYOUT,
  QUEST_FACTION_REWARD_LAYOUT,
  QUEST_INFO_LAYOUT,
  QUEST_SORT_LAYOUT,
  QUEST_XP_LAYOUT,
  WORLD_MAP_AREA_LAYOUT,
} from '../../src/extractors/dbc/layouts.js';
import type { WdbcCellInput } from './wdbc-builder.js';

/**
 * 集成测试用迷你 DBC 行构造器：列序与 3.3.5.12340 客户端一致，
 * 只填管道会读取的字段，其余补 0 / 空串。每个构造器自检列数，防止布局调整后夹具静默错位。
 */

/** 本服 DBC 为 locale 展开版：16 个 locale 字段 + mask，仅 zhCN（index 4）有值 */
export function locstring(zhCn: string): WdbcCellInput[] {
  return ['', '', '', '', zhCn, ...Array.from({ length: 11 }, () => ''), 16712190];
}

function assertWidth(
  layout: { readonly name: string; readonly fieldCount: number },
  row: readonly WdbcCellInput[],
): void {
  if (row.length !== layout.fieldCount) {
    throw new Error(`${layout.name} 夹具列数 ${row.length} 与布局 ${layout.fieldCount} 不一致`);
  }
}

/** Faction 57 列：0–22 为 ID / 声望索引 / 基础声望×16 / 父阵营 / spillover×4，Name_lang 自 23 起 */
export function factionRow(id: number, nameZh: string): WdbcCellInput[] {
  const head: WdbcCellInput[] = Array.from({ length: 23 }, () => 0);
  head[0] = id;
  head[1] = { int32: -1 };
  const row = [...head, ...locstring(nameZh), ...Array.from({ length: 17 }, () => '')];
  assertWidth(FACTION, row);
  return row;
}

const FACTION = { name: 'Faction', fieldCount: 57 };

export interface AreaRowOverrides {
  readonly areaBit?: number;
  readonly explorationLevel?: number;
  readonly areaLevel?: number;
  readonly factionGroupMask?: number;
  readonly zoneMusic?: number;
}

/** AreaTable：ID / ContinentID / ParentAreaID / AreaBit / … / AreaLevel / AreaName_lang / FactionGroupMask / … */
export function areaRow(
  id: number,
  mapId: number,
  parentAreaId: number,
  nameZh: string,
  overrides: AreaRowOverrides = {},
): WdbcCellInput[] {
  const row: WdbcCellInput[] = [
    id,
    mapId,
    parentAreaId,
    overrides.areaBit ?? 1234,
    0,
    0,
    0,
    overrides.zoneMusic ?? 0,
    0,
    overrides.explorationLevel ?? 0,
    { int32: overrides.areaLevel ?? -1 },
    ...locstring(nameZh),
    overrides.factionGroupMask ?? 0,
    0,
    0,
    0,
    0,
    { float: 0 },
    { float: 0 },
    0,
  ];
  assertWidth(AREA_TABLE_LAYOUT, row);
  return row;
}

export interface MapRowOverrides {
  readonly directory?: string;
  readonly instanceType?: number;
  readonly areaTableId?: number;
  readonly entranceMap?: number;
  readonly entranceX?: number;
  readonly entranceY?: number;
  readonly expansion?: number;
  readonly maxPlayers?: number;
}

/** Map：ID / Directory / InstanceType / … / MapName_lang / AreaTableID / … / EntranceMap / EntranceX / EntranceY / … */
export function mapRow(
  id: number,
  mapNameZh: string,
  overrides: MapRowOverrides = {},
): WdbcCellInput[] {
  const row: WdbcCellInput[] = [
    id,
    overrides.directory ?? '',
    overrides.instanceType ?? 0,
    0,
    0,
    ...locstring(mapNameZh),
    overrides.areaTableId ?? 0,
    ...locstring(''),
    ...locstring(''),
    0,
    { float: 0 },
    { int32: overrides.entranceMap ?? -1 },
    { float: overrides.entranceX ?? 0 },
    { float: overrides.entranceY ?? 0 },
    { int32: -1 },
    overrides.expansion ?? 0,
    0,
    overrides.maxPlayers ?? 0,
  ];
  assertWidth(MAP_LAYOUT, row);
  return row;
}

export interface Bounds {
  readonly yMin: number;
  readonly yMax: number;
  readonly xMin: number;
  readonly xMax: number;
}

/** 覆盖整张大陆的包围盒（真实世界坐标远在 ±1e6 以内），用于让某地图上的刷新点全部命中一个区域 */
export const WHOLE_CONTINENT: Bounds = {
  yMin: -1_000_000,
  yMax: 1_000_000,
  xMin: -1_000_000,
  xMax: 1_000_000,
};

/** WorldMapArea（单语言 enUS）：ID / MapID / AreaID / AreaName / Loc0..3（Ymax, Ymin, Xmax, Xmin）/ … */
export function wmaRow(
  id: number,
  mapId: number,
  areaId: number,
  name: string,
  bounds?: Bounds,
): WdbcCellInput[] {
  const row: WdbcCellInput[] = [
    id,
    mapId,
    areaId,
    name,
    { float: bounds?.yMax ?? 0 },
    { float: bounds?.yMin ?? 0 },
    { float: bounds?.xMax ?? 0 },
    { float: bounds?.xMin ?? 0 },
    0,
    0,
    0,
  ];
  assertWidth(WORLD_MAP_AREA_LAYOUT, row);
  return row;
}

/** DungeonMap 8 列：ID / MapID / Floor / LocY0 (min) / LocY1 (max) / LocX0 (min) / LocX1 (max) / Flags */
export function dungeonMapRow(
  id: number,
  mapId: number,
  floor: number,
  bounds?: Bounds,
): WdbcCellInput[] {
  const row: WdbcCellInput[] = [
    id,
    mapId,
    floor,
    { float: bounds?.yMin ?? 0 },
    { float: bounds?.yMax ?? 0 },
    { float: bounds?.xMin ?? 0 },
    { float: bounds?.xMax ?? 0 },
    0,
  ];
  assertWidth(DUNGEON_MAP_LAYOUT, row);
  return row;
}

/** Lock 33 列：ID / Type×8 / Index×8 / Skill×8 / Action×8；每把锁最多 8 组开启方式 */
export function lockRow(
  id: number,
  keys: readonly { type: number; index: number; skill: number }[],
): WdbcCellInput[] {
  const slots = Array.from({ length: 8 }, (_, i) => keys[i] ?? { type: 0, index: 0, skill: 0 });
  const row: WdbcCellInput[] = [
    id,
    ...slots.map((key) => key.type),
    ...slots.map((key) => key.index),
    ...slots.map((key) => key.skill),
    ...Array.from({ length: 8 }, () => 0),
  ];
  assertWidth(LOCK_LAYOUT, row);
  return row;
}

/** LockType 53 列：ID / Name_lang / Verb_lang / Cursor_lang / GlobalName */
export function lockTypeRow(id: number, nameZh: string): WdbcCellInput[] {
  const row: WdbcCellInput[] = [id, ...locstring(nameZh), ...locstring(''), ...locstring(''), ''];
  assertWidth(LOCK_TYPE_LAYOUT, row);
  return row;
}

export interface ExtendedCostOverrides {
  readonly honorPoints?: number;
  readonly arenaPoints?: number;
  readonly reqArenaRating?: number;
  readonly reqItems?: readonly { itemId: number; count: number }[];
}

/** ItemExtendedCost 16 列：ID / 荣誉 / 竞技场点数 / 竞技场槽位 / ReqItem×5 / ReqItemCount×5 / 个人评级 / PurchaseGroup */
export function itemExtendedCostRow(
  id: number,
  overrides: ExtendedCostOverrides = {},
): WdbcCellInput[] {
  const items = Array.from({ length: 5 }, (_, i) => overrides.reqItems?.[i]?.itemId ?? 0);
  const counts = Array.from({ length: 5 }, (_, i) => overrides.reqItems?.[i]?.count ?? 0);
  const row: WdbcCellInput[] = [
    id,
    overrides.honorPoints ?? 0,
    overrides.arenaPoints ?? 0,
    0,
    ...items,
    ...counts,
    overrides.reqArenaRating ?? 0,
    0,
  ];
  assertWidth(ITEM_EXTENDED_COST_LAYOUT, row);
  return row;
}

function difficultyCells(values: readonly number[]): WdbcCellInput[] {
  return values.map((value) => (value < 0 ? { int32: value } : value));
}

/** QuestXP 11 列：ID（等级）/ Difficulty×10（下标 = RewardXPDifficulty，0 与 9 恒为 0） */
export function questXpRow(level: number, difficulties: readonly number[]): WdbcCellInput[] {
  const row: WdbcCellInput[] = [level, ...difficultyCells(difficulties)];
  assertWidth(QUEST_XP_LAYOUT, row);
  return row;
}

/** QuestFactionReward 11 列：ID（1 增益 / 2 损失）/ Difficulty×10；损失行存负数 */
export function questFactionRewardRow(
  id: number,
  difficulties: readonly number[],
): WdbcCellInput[] {
  const row: WdbcCellInput[] = [id, ...difficultyCells(difficulties)];
  assertWidth(QUEST_FACTION_REWARD_LAYOUT, row);
  return row;
}

/** QuestSort 18 列：ID / SortName_lang（zhCN 在 index 5） */
export function questSortRow(id: number, nameZh: string): WdbcCellInput[] {
  const row: WdbcCellInput[] = [id, ...locstring(nameZh)];
  assertWidth(QUEST_SORT_LAYOUT, row);
  return row;
}

/** QuestInfo 18 列：ID / InfoName_lang（zhCN 在 index 5） */
export function questInfoRow(id: number, nameZh: string): WdbcCellInput[] {
  const row: WdbcCellInput[] = [id, ...locstring(nameZh)];
  assertWidth(QUEST_INFO_LAYOUT, row);
  return row;
}
