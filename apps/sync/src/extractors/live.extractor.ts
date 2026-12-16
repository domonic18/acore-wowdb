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

/** 带上级区域的线上区域：任务根区域沿 parentZoneId 上溯 */
export interface LiveZoneNode extends LiveZoneRef {
  readonly parentZoneId: number | null;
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

export async function extractLiveZones(wowDb: WowDbClient): Promise<Map<number, LiveZoneNode>> {
  const rows = await wowDb.query<LiveZoneRow>(
    'SELECT id, name_zh, name_en, parent_zone_id FROM wowdb_zones',
  );
  const zones = new Map<number, LiveZoneNode>();
  for (const row of rows) {
    zones.set(Number(row.id), {
      id: Number(row.id),
      nameZh: row.name_zh,
      nameEn: row.name_en,
      parentZoneId: row.parent_zone_id === null ? null : Number(row.parent_zone_id),
    });
  }
  return zones;
}

/** 只要 ID 的线上实体集合：任务关系的外键过滤不需要名称等字段 */
export async function extractLiveEntityIds(
  wowDb: WowDbClient,
  table: 'wowdb_items' | 'wowdb_creatures' | 'wowdb_objects',
): Promise<ReadonlySet<number>> {
  const rows = await wowDb.query<LiveIdRow>(`SELECT id FROM \`${table}\``);
  return new Set(rows.map((row) => Number(row.id)));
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
