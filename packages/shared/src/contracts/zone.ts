import { z } from 'zod';

import { ZONE_TYPES } from '../constants/game.js';
import { paginationQuerySchema } from './common.js';

/** 列表筛选的整型入参：空串视为未传（URL Query 分享残留 `&type=&` 不得被强转成 0） */
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce.number().int().min(min).max(max).optional(),
  );

/** `z.coerce.boolean()` 会把 "false" 判成 true，查询串必须显式映射 */
const optionalBoolean = z.preprocess((value) => {
  if (value === '' || value === undefined) return undefined;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  return value;
}, z.boolean().optional());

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
});
export type ZoneSummary = z.infer<typeof zoneSummarySchema>;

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
