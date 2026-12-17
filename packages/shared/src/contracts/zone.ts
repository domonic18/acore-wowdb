import { z } from 'zod';

import { ZONE_TYPES } from '../constants/game.js';
import { optionalBoolean, optionalInt, paginationQuerySchema } from './common.js';

/** `-` 前缀表示降序 */
export const ZONE_SORT_VALUES = ['id', '-id', 'level', '-level', 'name', '-name'] as const;
export type ZoneSort = (typeof ZONE_SORT_VALUES)[number];

export const zoneListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  type: z.enum(ZONE_TYPES).optional(),
  expansion: optionalInt(0, 2),
  /** 仅顶级区域（不含子区域） */
  topOnly: optionalBoolean,
  /** 某区域的直接子区域 */
  parent: optionalInt(1, 65535),
  /** 所属大陆地图 ID（0 东部王国 / 1 卡利姆多 / 530 外域 / 571 诺森德） */
  mapId: optionalInt(0, 65535),
  sort: z.enum(ZONE_SORT_VALUES).default('id'),
});
export type ZoneListQuery = z.infer<typeof zoneListQuerySchema>;

const nonNegative = z.number().int().min(0);

/** 区域列表行：仓储层 snake_case 列已映射为 camelCase */
export const zoneSummarySchema = z.object({
  id: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  /** AreaTable.ParentAreaID；顶级区域为 null */
  parentId: z.number().int().positive().nullable(),
  /** AreaTable.ContinentID（所属地图，大陆地图也作为「所属大洲」展示） */
  mapId: nonNegative,
  zoneType: z.enum(ZONE_TYPES),
  /** 大陆地图上的区域记录其地图 ID，副本 / 战场等为 null */
  continentId: nonNegative.nullable(),
  /** 由该区域刷新生物的等级区间推导，0 表示未知 */
  minLevel: nonNegative,
  maxLevel: nonNegative,
  floorCount: nonNegative,
  expansion: nonNegative.max(2),
  /** 运营方未开放（核心 disables 表 / 封禁模块）：列表保留并标注，详情页横幅说明 */
  disabled: z.boolean().default(false),
});
export type ZoneSummary = z.infer<typeof zoneSummarySchema>;

const worldMapBoundsSchema = z.object({
  xMin: z.number(),
  xMax: z.number(),
  yMin: z.number(),
  yMax: z.number(),
});
const floorBoundsSchema = z.object({
  floor: z.number().int().min(1),
  xMin: z.number(),
  xMax: z.number(),
  yMin: z.number(),
  yMax: z.number(),
});
export type WorldMapBounds = z.infer<typeof worldMapBoundsSchema>;
export type DungeonFloorBounds = z.infer<typeof floorBoundsSchema>;

/** 区域禁用来源：`disables` 表（sourceType 2 MAP）或 mod-keep-out 封禁模块 */
export const ZONE_DISABLED_SOURCES = ['disables', 'keepout'] as const;
export type ZoneDisabledSource = (typeof ZONE_DISABLED_SOURCES)[number];

/** 禁用详情：来源 + 生效难度（disables.flags 位掩码展开，0 表示全部）+ 运营备注 */
export const zoneDisabledSchema = z.object({
  sources: z.array(z.enum(ZONE_DISABLED_SOURCES)).min(1),
  /** 生效的难度序号（从 1 起）；空数组表示全部难度 */
  modes: z.array(z.number().int().positive()),
  comment: z.string().default(''),
});
export type ZoneDisabled = z.infer<typeof zoneDisabledSchema>;

/** wowdb_zones.detail_json 的结构：AreaTable / Map.dbc 原值，全部带默认值 */
export const zoneDetailJsonSchema = z.object({
  /** 探索成就位索引 */
  areaBit: z.number().int().default(0),
  explorationLevel: nonNegative.default(0),
  /** 建议等级；副本 / 城市等为 -1 */
  areaLevel: z.number().int().default(-1),
  /** 0 争夺 / 2 联盟 / 4 部落 / 6 双方 */
  factionGroupMask: nonNegative.default(0),
  flags: nonNegative.default(0),
  ambienceId: nonNegative.default(0),
  zoneMusic: nonNegative.default(0),
  introSound: nonNegative.default(0),
  minElevation: z.number().default(0),
  /** 所属地图中文名（Map.dbc MapName） */
  mapNameZh: z.string().default(''),
  mapDirectory: z.string().default(''),
  /** 副本入口所在地图与坐标；无入口为 null */
  entranceMap: nonNegative.nullable().default(null),
  entranceX: z.number().nullable().default(null),
  entranceY: z.number().nullable().default(null),
  maxPlayers: nonNegative.default(0),
  /** 是否有世界地图贴图（WorldMapArea 非零界行） */
  hasMapTexture: z.boolean().default(false),
  /** 该区域对应的 WorldMapArea 行 ID（任务 POI 投影用） */
  worldMapAreaIds: z.array(nonNegative).default([]),
  /** 区域地图投影边界（WorldMapArea 非零界行）；无投影为 null */
  bounds: worldMapBoundsSchema.nullable().default(null),
  /** 副本楼层包围盒（DungeonMap，floor 从 1 起，已按 floor 去重） */
  floorBounds: z.array(floorBoundsSchema).default([]),
  /** 运营方禁用详情；未禁用为 null */
  disabled: zoneDisabledSchema.nullable().default(null),
});
export type ZoneDetailJson = z.infer<typeof zoneDetailJsonSchema>;

/** GET /zones/:id 出参：列表字段 + 父区域 / 地图名 + 解析后的 detail_json */
export const zoneDetailSchema = zoneSummarySchema.extend({
  parentNameZh: z.string().default(''),
  parentNameEn: z.string().default(''),
  mapNameZh: z.string().default(''),
  /** 直接子区域数量 */
  childCount: nonNegative,
  detail: zoneDetailJsonSchema,
});
export type ZoneDetail = z.infer<typeof zoneDetailSchema>;

/** GET /zones/:id/creatures 出参行：该区域（含子区域）有刷新点的生物 */
export const zoneCreatureSchema = z.object({
  id: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  subNameZh: z.string().default(''),
  minLevel: nonNegative,
  maxLevel: nonNegative,
  rankType: nonNegative,
  isBoss: z.boolean(),
  spawnCount: z.number().int().positive(),
});
export type ZoneCreature = z.infer<typeof zoneCreatureSchema>;

/** GET /zones/:id/objects 出参行：该区域（含子区域）有刷新点的物体 */
export const zoneObjectSchema = z.object({
  id: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  objectType: nonNegative.max(35),
  spawnCount: z.number().int().positive(),
});
export type ZoneObject = z.infer<typeof zoneObjectSchema>;
