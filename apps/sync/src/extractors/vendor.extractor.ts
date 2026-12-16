import type { ItemExtendedCostsTable } from '@acore-wowdb/db';
import type { RowDataPacket } from 'mysql2/promise';

import type { DbcSource } from './dbc/dbc-source.js';
import { ITEM_EXTENDED_COST_FIELDS, ITEM_EXTENDED_COST_LAYOUT } from './dbc/layouts.js';
import type { WorldDbClient } from './world-db.js';

/** ItemExtendedCost.dbc ReqItem_1..5 / ReqItemCount_1..5 */
const REQ_ITEM_SLOTS = 5;

export interface VendorRow {
  readonly creatureId: number;
  readonly slot: number;
  readonly itemId: number;
  /** 0 = 无限库存 */
  readonly maxCount: number;
  /** 库存恢复周期（秒），0 = 即时 */
  readonly incrTimeSec: number;
  readonly extendedCostId: number;
  /** item_template.BuyPrice 单价（铜）；物品不存在源库时为 0 */
  readonly buyPrice: number;
}

export interface VendorExtractionResult {
  readonly vendors: readonly VendorRow[];
  readonly sourceAnchor: string;
  readonly totalSourceCount: number;
}

interface RawVendorSqlRow extends RowDataPacket {
  creatureId: number;
  slot: number;
  itemId: number;
  maxCount: number;
  incrTime: number;
  extendedCostId: number;
  buyPrice: number | null;
}

interface AnchorRow extends RowDataPacket {
  cnt: number;
  vendors: number;
}

/** 读取 npc_vendor ⋈ item_template.BuyPrice；item 为负或物品已不存在的行交给构建器过滤 */
export async function extractVendors(worldDb: WorldDbClient): Promise<VendorExtractionResult> {
  const anchorRows = await worldDb.query<AnchorRow>(
    'SELECT COUNT(*) AS cnt, COUNT(DISTINCT entry) AS vendors FROM npc_vendor',
  );
  const totalSourceCount = Number(anchorRows[0]?.cnt ?? 0);
  const sourceAnchor = `npc_vendor:count=${totalSourceCount},vendors=${Number(anchorRows[0]?.vendors ?? 0)}`;

  const rows = await worldDb.query<RawVendorSqlRow>(
    `SELECT v.entry AS creatureId, v.slot, v.item AS itemId, v.maxcount AS maxCount,
       v.incrtime AS incrTime, v.ExtendedCost AS extendedCostId, t.BuyPrice AS buyPrice
     FROM npc_vendor v
     LEFT JOIN item_template t ON t.entry = v.item
     ORDER BY v.entry ASC, v.slot ASC, v.item ASC, v.ExtendedCost ASC`,
  );

  const vendors: VendorRow[] = rows.map((row) => ({
    creatureId: Number(row.creatureId),
    slot: Number(row.slot),
    itemId: Number(row.itemId),
    maxCount: Number(row.maxCount),
    incrTimeSec: Number(row.incrTime),
    extendedCostId: Number(row.extendedCostId),
    buyPrice: Number(row.buyPrice ?? 0),
  }));

  return { vendors, sourceAnchor, totalSourceCount };
}

/** ItemExtendedCost.dbc → 荣誉 / 竞技场点数 / 个人评级 / 所需物品（仅保留 count 非零的槽位） */
export async function extractItemExtendedCosts(dbcSource: DbcSource): Promise<{
  readonly records: ItemExtendedCostsTable[];
  readonly dbcFingerprint: string;
}> {
  const table = await dbcSource.open(ITEM_EXTENDED_COST_LAYOUT);

  const records: ItemExtendedCostsTable[] = [];
  for (let row = 0; row < table.table.rowCount; row++) {
    const reqItems: { itemId: number; count: number }[] = [];
    for (let slot = 0; slot < REQ_ITEM_SLOTS; slot++) {
      const itemId = table.table.uint32(row, ITEM_EXTENDED_COST_FIELDS.REQ_ITEM_1 + slot);
      const count = table.table.uint32(row, ITEM_EXTENDED_COST_FIELDS.REQ_ITEM_COUNT_1 + slot);
      if (itemId > 0 && count > 0) reqItems.push({ itemId, count });
    }
    records.push({
      id: table.table.uint32(row, ITEM_EXTENDED_COST_FIELDS.ID),
      honor_points: table.table.uint32(row, ITEM_EXTENDED_COST_FIELDS.REQ_HONOR_POINTS),
      arena_points: table.table.uint32(row, ITEM_EXTENDED_COST_FIELDS.REQ_ARENA_POINTS),
      req_arena_rating: table.table.uint32(
        row,
        ITEM_EXTENDED_COST_FIELDS.REQ_PERSONAL_ARENA_RATING,
      ),
      req_items_json: reqItems,
    });
  }

  records.sort((a, b) => a.id - b.id);
  return { records, dbcFingerprint: `IEC:${table.fingerprint.slice(0, 10)}` };
}
