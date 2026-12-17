import type { DungeonFloorBounds, WorldMapBounds } from '@acore-wowdb/shared';
import { zoneDetailJsonSchema } from '@acore-wowdb/shared';
import type { RowDataPacket } from 'mysql2/promise';

import type { WowDbClient } from '../loaders/target-db.js';

/**
 * 线上派生库的实体引用：物体 / 商人管道不重建物品与生物，但守卫要求 loot_index / item_sources /
 * vendors 的外键命中线上 wowdb_items / wowdb_creatures，来源行的 extra_json 也需冗余名称。
 */
export interface LiveItemRef {
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly itemLevel: number;
  /** 物品当前线上 source_mask：坐骑来源沿用缰绳物品已算好的获取途径 */
  readonly sourceMask: number;
}

export interface LiveZoneRef {
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
}

/** 带上级区域与地图投影信息的线上区域：任务根区域沿 parentZoneId 上溯，POI 按 bounds / 楼层投影 */
export interface LiveZoneNode extends LiveZoneRef {
  readonly parentZoneId: number | null;
  readonly mapId: number;
  readonly worldMapAreaIds: readonly number[];
  readonly bounds: WorldMapBounds | null;
  readonly floorBounds: readonly DungeonFloorBounds[];
}

export interface LiveCreatureRef {
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly maxLevel: number;
}

interface LiveItemRow extends RowDataPacket {
  id: number;
  name_zh: string;
  name_en: string;
  item_level: number;
  source_mask: number;
}

interface LiveZoneRow extends RowDataPacket {
  id: number;
  name_zh: string;
  name_en: string;
  parent_zone_id: number | null;
  map_id: number;
  detail_json: unknown;
}

interface LiveIdRow extends RowDataPacket {
  id: number;
}

interface LiveCreatureRow extends RowDataPacket {
  id: number;
  name_zh: string;
  name_en: string;
  max_level: number;
}

export async function extractLiveItems(wowDb: WowDbClient): Promise<Map<number, LiveItemRef>> {
  const rows = await wowDb.query<LiveItemRow>(
    'SELECT id, name_zh, name_en, item_level, source_mask FROM wowdb_items',
  );
  const items = new Map<number, LiveItemRef>();
  for (const row of rows) {
    items.set(Number(row.id), {
      id: Number(row.id),
      nameZh: row.name_zh,
      nameEn: row.name_en,
      itemLevel: Number(row.item_level),
      sourceMask: Number(row.source_mask),
    });
  }
  return items;
}

function parseZoneDetail(raw: unknown) {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  const parsed = zoneDetailJsonSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function extractLiveZones(wowDb: WowDbClient): Promise<Map<number, LiveZoneNode>> {
  const rows = await wowDb.query<LiveZoneRow>(
    'SELECT id, name_zh, name_en, parent_zone_id, map_id, detail_json FROM wowdb_zones',
  );
  const zones = new Map<number, LiveZoneNode>();
  for (const row of rows) {
    const detail = parseZoneDetail(row.detail_json);
    zones.set(Number(row.id), {
      id: Number(row.id),
      nameZh: row.name_zh,
      nameEn: row.name_en,
      parentZoneId: row.parent_zone_id === null ? null : Number(row.parent_zone_id),
      mapId: Number(row.map_id),
      worldMapAreaIds: detail?.worldMapAreaIds ?? [],
      bounds: detail?.bounds ?? null,
      floorBounds: detail?.floorBounds ?? [],
    });
  }
  return zones;
}

/** 只要 ID 的线上实体集合：任务关系的外键过滤不需要名称等字段 */
export async function extractLiveEntityIds(
  wowDb: WowDbClient,
  table: 'wowdb_items' | 'wowdb_creatures' | 'wowdb_objects' | 'wowdb_spells',
): Promise<ReadonlySet<number>> {
  const rows = await wowDb.query<LiveIdRow>(`SELECT id FROM \`${table}\``);
  return new Set(rows.map((row) => Number(row.id)));
}

interface LiveDisplayIdRow extends RowDataPacket {
  display_id: number;
}

export interface LiveDisplayIds {
  /** 线上 wowdb_items.display_id 去重（> 0） */
  readonly itemDisplayIds: ReadonlySet<number>;
  /** 线上 wowdb_creatures.display_id 去重（非空且 > 0） */
  readonly creatureDisplayIds: ReadonlySet<number>;
}

/** 3D 模型管道只物化线上已有物品 / 生物引用的 display */
export async function extractLiveDisplayIds(wowDb: WowDbClient): Promise<LiveDisplayIds> {
  const [itemRows, creatureRows] = await Promise.all([
    wowDb.query<LiveDisplayIdRow>(
      'SELECT DISTINCT display_id FROM wowdb_items WHERE display_id > 0 ORDER BY display_id ASC',
    ),
    wowDb.query<LiveDisplayIdRow>(
      'SELECT DISTINCT display_id FROM wowdb_creatures WHERE display_id IS NOT NULL AND display_id > 0 ORDER BY display_id ASC',
    ),
  ]);
  return {
    itemDisplayIds: new Set(itemRows.map((row) => Number(row.display_id))),
    creatureDisplayIds: new Set(creatureRows.map((row) => Number(row.display_id))),
  };
}

export async function extractLiveCreatures(
  wowDb: WowDbClient,
): Promise<Map<number, LiveCreatureRef>> {
  const rows = await wowDb.query<LiveCreatureRow>(
    'SELECT id, name_zh, name_en, max_level FROM wowdb_creatures',
  );
  const creatures = new Map<number, LiveCreatureRef>();
  for (const row of rows) {
    creatures.set(Number(row.id), {
      id: Number(row.id),
      nameZh: row.name_zh,
      nameEn: row.name_en,
      maxLevel: Number(row.max_level),
    });
  }
  return creatures;
}

/** 套装部件 / 货币物品：线上物品的展示明细（列表与详情直接物化进 items_json） */
export interface LiveItemDetail {
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly icon: string;
  readonly quality: number;
  readonly itemLevel: number;
  readonly requiredLevel: number;
  readonly inventoryType: number;
  readonly classMask: number;
  readonly descriptionZh: string | null;
}

interface LiveItemDetailRow extends RowDataPacket {
  id: number;
  name_zh: string;
  name_en: string;
  icon: string;
  quality: number;
  item_level: number;
  required_level: number;
  inventory_type: number;
  allowable_class_mask: number;
  description_zh: string | null;
}

/** 套装加成法术：线上法术的名称 / 图标 / 解析后描述 */
export interface LiveSpellRef {
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly icon: string;
  readonly descriptionZh: string | null;
}

interface LiveSpellRow extends RowDataPacket {
  id: number;
  name_zh: string;
  name_en: string;
  icon: string;
  description_parsed_zh: string | null;
}

export interface LiveSkillLineRef {
  readonly id: number;
  readonly categoryId: number | null;
  readonly categoryNameZh: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly icon: string;
}

interface LiveSkillLineRow extends RowDataPacket {
  id: number;
  category_id: number | null;
  category_name_zh: string;
  name_zh: string;
  name_en: string;
  icon: string;
}

const ID_CHUNK_SIZE = 500;

/** 按 ID 集合分块 `IN (...)` 查询（参数化），单块不超过 500 个占位符 */
async function queryByIds<T extends { id: number }>(
  wowDb: WowDbClient,
  selectSql: string,
  ids: Iterable<number>,
): Promise<T[]> {
  const unique = [...new Set(ids)];
  const rows: T[] = [];
  for (let offset = 0; offset < unique.length; offset += ID_CHUNK_SIZE) {
    const chunk = unique.slice(offset, offset + ID_CHUNK_SIZE);
    const part = await wowDb.query<T>(
      `${selectSql} WHERE id IN (${chunk.map(() => '?').join(',')})`,
      chunk,
    );
    rows.push(...part);
  }
  return rows;
}

export async function extractLiveItemDetails(
  wowDb: WowDbClient,
  ids: Iterable<number>,
): Promise<Map<number, LiveItemDetail>> {
  const rows = await queryByIds<LiveItemDetailRow>(
    wowDb,
    `SELECT id, name_zh, name_en, icon, quality, item_level, required_level, inventory_type,
            allowable_class_mask, description_zh
       FROM wowdb_items`,
    ids,
  );
  const items = new Map<number, LiveItemDetail>();
  for (const row of rows) {
    items.set(Number(row.id), {
      id: Number(row.id),
      nameZh: row.name_zh,
      nameEn: row.name_en,
      icon: row.icon,
      quality: Number(row.quality),
      itemLevel: Number(row.item_level),
      requiredLevel: Number(row.required_level),
      inventoryType: Number(row.inventory_type),
      classMask: Number(row.allowable_class_mask),
      descriptionZh: row.description_zh,
    });
  }
  return items;
}

export async function extractLiveSpellRefs(
  wowDb: WowDbClient,
  ids: Iterable<number>,
): Promise<Map<number, LiveSpellRef>> {
  const rows = await queryByIds<LiveSpellRow>(
    wowDb,
    'SELECT id, name_zh, name_en, icon, description_parsed_zh FROM wowdb_spells',
    ids,
  );
  const spells = new Map<number, LiveSpellRef>();
  for (const row of rows) {
    spells.set(Number(row.id), {
      id: Number(row.id),
      nameZh: row.name_zh,
      nameEn: row.name_en,
      icon: row.icon,
      descriptionZh: row.description_parsed_zh,
    });
  }
  return spells;
}

/** 专业行由法术管道维护，字典管道只读出来写 skill 检索行 */
export async function extractLiveSkillLines(wowDb: WowDbClient): Promise<LiveSkillLineRef[]> {
  const rows = await wowDb.query<LiveSkillLineRow>(
    'SELECT id, category_id, category_name_zh, name_zh, name_en, icon FROM wowdb_skill_lines ORDER BY id ASC',
  );
  return rows.map((row) => ({
    id: Number(row.id),
    categoryId: row.category_id === null ? null : Number(row.category_id),
    categoryNameZh: row.category_name_zh,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    icon: row.icon,
  }));
}
