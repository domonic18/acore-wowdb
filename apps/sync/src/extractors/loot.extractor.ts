import type { RowDataPacket } from 'mysql2/promise';

import type { WorldDbClient } from './world-db.js';

export interface LootTemplateEntry {
  readonly entry: number;
  readonly item: number;
  readonly reference: number;
  readonly chance: number;
  readonly questRequired: boolean;
  readonly lootMode: number;
  readonly groupId: number;
  readonly minCount: number;
  readonly maxCount: number;
}

export interface CreatureLootRef {
  readonly entry: number;
  readonly lootId: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly level: number;
}

export interface LootExtractionResult {
  readonly creatureLootByLootId: Map<number, LootTemplateEntry[]>;
  readonly referenceLootById: Map<number, LootTemplateEntry[]>;
  readonly creaturesByLootId: Map<number, CreatureLootRef[]>;
  /** key = item_template.DisenchantID（即 disenchant_loot_template.Entry） */
  readonly disenchantLootById: Map<number, LootTemplateEntry[]>;
}

interface RawLootSqlRow extends RowDataPacket {
  Entry: number;
  Item: number;
  Reference: number;
  Chance: number;
  QuestRequired: number;
  LootMode: number;
  GroupId: number;
  MinCount: number;
  MaxCount: number;
}

interface RawCreatureSqlRow extends RowDataPacket {
  entry: number;
  lootid: number;
  name: string;
  name_zh: string | null;
  maxlevel: number;
}

function groupLootRows(rows: readonly RawLootSqlRow[]): Map<number, LootTemplateEntry[]> {
  const map = new Map<number, LootTemplateEntry[]>();
  for (const row of rows) {
    const entry: LootTemplateEntry = {
      entry: row.Entry,
      item: row.Item,
      reference: row.Reference,
      chance: Number(row.Chance),
      questRequired: row.QuestRequired !== 0,
      lootMode: row.LootMode,
      groupId: row.GroupId,
      minCount: Math.max(1, row.MinCount),
      maxCount: Math.max(1, row.MaxCount),
    };
    const bucket = map.get(row.Entry);
    if (bucket) {
      bucket.push(entry);
    } else {
      map.set(row.Entry, [entry]);
    }
  }
  return map;
}

export async function extractCreatureLoot(worldDb: WorldDbClient): Promise<LootExtractionResult> {
  const [creatureRows, referenceRows, creatures, disenchantRows] = await Promise.all([
    worldDb.query<RawLootSqlRow>(
      `SELECT Entry, Item, Reference, Chance, QuestRequired, LootMode, GroupId, MinCount, MaxCount
       FROM creature_loot_template`,
    ),
    worldDb.query<RawLootSqlRow>(
      `SELECT Entry, Item, Reference, Chance, QuestRequired, LootMode, GroupId, MinCount, MaxCount
       FROM reference_loot_template`,
    ),
    worldDb.query<RawCreatureSqlRow>(
      `SELECT ct.entry, ct.lootid, ct.name, ctl.Name AS name_zh, ct.maxlevel
       FROM creature_template ct
       LEFT JOIN creature_template_locale ctl ON ctl.entry = ct.entry AND ctl.locale = 'zhCN'
       WHERE ct.lootid > 0`,
    ),
    worldDb.query<RawLootSqlRow>(
      `SELECT Entry, Item, Reference, Chance, QuestRequired, LootMode, GroupId, MinCount, MaxCount
       FROM disenchant_loot_template`,
    ),
  ]);

  const creaturesByLootId = new Map<number, CreatureLootRef[]>();
  for (const row of creatures) {
    const nameEn = (row.name ?? '').trim();
    const nameZh = (row.name_zh ?? '').trim() || nameEn;
    const ref: CreatureLootRef = {
      entry: row.entry,
      lootId: row.lootid,
      nameZh,
      nameEn,
      level: Math.max(0, row.maxlevel),
    };
    const bucket = creaturesByLootId.get(row.lootid);
    if (bucket) {
      bucket.push(ref);
    } else {
      creaturesByLootId.set(row.lootid, [ref]);
    }
  }

  return {
    creatureLootByLootId: groupLootRows(creatureRows),
    referenceLootById: groupLootRows(referenceRows),
    creaturesByLootId,
    disenchantLootById: groupLootRows(disenchantRows),
  };
}

export interface ObjectLootExtractionResult {
  readonly referenceLootById: Map<number, LootTemplateEntry[]>;
  /** Entry = CHEST / FISHINGHOLE 的 Data1 */
  readonly gameobjectLootByLootId: Map<number, LootTemplateEntry[]>;
  /** Entry = 容器物品 ID（锁盒 / 包裹） */
  readonly itemLootById: Map<number, LootTemplateEntry[]>;
  /** Entry = 区域 ID（AreaTable） */
  readonly fishingLootByZoneId: Map<number, LootTemplateEntry[]>;
}

const LOOT_TEMPLATE_COLUMNS =
  'Entry, Item, Reference, Chance, QuestRequired, LootMode, GroupId, MinCount, MaxCount';

/** 物体侧三类掉落模板 + 引用模板（箱子 / 钓鱼池 / 容器物品 / 区域钓鱼） */
export async function extractObjectLoot(
  worldDb: WorldDbClient,
): Promise<ObjectLootExtractionResult> {
  const [gameobjectRows, itemRows, fishingRows, referenceRows] = await Promise.all([
    worldDb.query<RawLootSqlRow>(`SELECT ${LOOT_TEMPLATE_COLUMNS} FROM gameobject_loot_template`),
    worldDb.query<RawLootSqlRow>(`SELECT ${LOOT_TEMPLATE_COLUMNS} FROM item_loot_template`),
    worldDb.query<RawLootSqlRow>(`SELECT ${LOOT_TEMPLATE_COLUMNS} FROM fishing_loot_template`),
    worldDb.query<RawLootSqlRow>(`SELECT ${LOOT_TEMPLATE_COLUMNS} FROM reference_loot_template`),
  ]);

  return {
    referenceLootById: groupLootRows(referenceRows),
    gameobjectLootByLootId: groupLootRows(gameobjectRows),
    itemLootById: groupLootRows(itemRows),
    fishingLootByZoneId: groupLootRows(fishingRows),
  };
}
