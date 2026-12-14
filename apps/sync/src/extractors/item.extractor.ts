import type { RowDataPacket } from 'mysql2/promise';

import type { DbcSource } from './dbc/dbc-source.js';
import { ITEM_DISPLAY_INFO_FIELDS, ITEM_DISPLAY_INFO_LAYOUT } from './dbc/layouts.js';
import type { WorldDbClient } from './world-db.js';

export interface RawItemFields {
  entry: number;
  class: number;
  subclass: number;
  name: string;
  displayid: number;
  Quality: number;
  Flags: number;
  FlagsExtra: number;
  BuyCount: number;
  BuyPrice: number;
  SellPrice: number;
  InventoryType: number;
  AllowableClass: number;
  AllowableRace: number;
  ItemLevel: number;
  RequiredLevel: number;
  RequiredSkill: number;
  RequiredSkillRank: number;
  requiredspell: number;
  requiredhonorrank: number;
  RequiredReputationFaction: number;
  RequiredReputationRank: number;
  maxcount: number;
  stackable: number;
  ContainerSlots: number;
  stat_type1: number;
  stat_value1: number;
  stat_type2: number;
  stat_value2: number;
  stat_type3: number;
  stat_value3: number;
  stat_type4: number;
  stat_value4: number;
  stat_type5: number;
  stat_value5: number;
  stat_type6: number;
  stat_value6: number;
  stat_type7: number;
  stat_value7: number;
  stat_type8: number;
  stat_value8: number;
  stat_type9: number;
  stat_value9: number;
  stat_type10: number;
  stat_value10: number;
  dmg_min1: number;
  dmg_max1: number;
  dmg_type1: number;
  dmg_min2: number;
  dmg_max2: number;
  dmg_type2: number;
  armor: number;
  holy_res: number;
  fire_res: number;
  nature_res: number;
  frost_res: number;
  shadow_res: number;
  arcane_res: number;
  delay: number;
  spellid_1: number;
  spelltrigger_1: number;
  spellcharges_1: number;
  spellppmRate_1: number;
  spellcooldown_1: number;
  spellcategory_1: number;
  spellcategorycooldown_1: number;
  spellid_2: number;
  spelltrigger_2: number;
  spellcharges_2: number;
  spellppmRate_2: number;
  spellcooldown_2: number;
  spellcategory_2: number;
  spellcategorycooldown_2: number;
  spellid_3: number;
  spelltrigger_3: number;
  spellcharges_3: number;
  spellppmRate_3: number;
  spellcooldown_3: number;
  spellcategory_3: number;
  spellcategorycooldown_3: number;
  spellid_4: number;
  spelltrigger_4: number;
  spellcharges_4: number;
  spellppmRate_4: number;
  spellcooldown_4: number;
  spellcategory_4: number;
  spellcategorycooldown_4: number;
  spellid_5: number;
  spelltrigger_5: number;
  spellcharges_5: number;
  spellppmRate_5: number;
  spellcooldown_5: number;
  spellcategory_5: number;
  spellcategorycooldown_5: number;
  bonding: number;
  description: string;
  startquest: number;
  lockid: number;
  Material: number;
  RandomProperty: number;
  RandomSuffix: number;
  itemset: number;
  MaxDurability: number;
  socketColor_1: number;
  socketContent_1: number;
  socketColor_2: number;
  socketContent_2: number;
  socketColor_3: number;
  socketContent_3: number;
  socketBonus: number;
  GemProperties: number;
  RequiredDisenchantSkill: number;
  duration: number;
  ItemLimitCategory: number;
  HolidayId: number;
  DisenchantID: number;
}

export type RawItemRow = RawItemFields & RowDataPacket;

interface RawItemLocaleRow extends RowDataPacket {
  ID: number;
  Name: string | null;
  Description: string | null;
}

interface AnchorRow extends RowDataPacket {
  cnt: number;
  max_entry: number;
}

export interface ItemLocaleEntry {
  readonly nameZh: string;
  readonly descriptionZh: string;
}

export interface ExtractItemsOptions {
  readonly limit?: number;
  readonly batchSize?: number;
}

export interface ItemExtractionResult {
  readonly items: RawItemRow[];
  readonly locales: Map<number, ItemLocaleEntry>;
  readonly iconsByDisplayId: Map<number, string>;
  readonly dbcFingerprint: string;
  readonly sourceAnchor: string;
  readonly totalSourceCount: number;
}

const DEFAULT_BATCH_SIZE = 5000;

const ITEM_TEMPLATE_SELECT = `
  SELECT
    entry, class, subclass, name, displayid, Quality, Flags, FlagsExtra,
    BuyCount, BuyPrice, SellPrice, InventoryType, AllowableClass, AllowableRace,
    ItemLevel, RequiredLevel, RequiredSkill, RequiredSkillRank, requiredspell,
    requiredhonorrank, RequiredReputationFaction, RequiredReputationRank,
    maxcount, stackable, ContainerSlots,
    stat_type1, stat_value1, stat_type2, stat_value2, stat_type3, stat_value3,
    stat_type4, stat_value4, stat_type5, stat_value5, stat_type6, stat_value6,
    stat_type7, stat_value7, stat_type8, stat_value8, stat_type9, stat_value9,
    stat_type10, stat_value10,
    dmg_min1, dmg_max1, dmg_type1, dmg_min2, dmg_max2, dmg_type2,
    armor, holy_res, fire_res, nature_res, frost_res, shadow_res, arcane_res, delay,
    spellid_1, spelltrigger_1, spellcharges_1, spellppmRate_1, spellcooldown_1, spellcategory_1, spellcategorycooldown_1,
    spellid_2, spelltrigger_2, spellcharges_2, spellppmRate_2, spellcooldown_2, spellcategory_2, spellcategorycooldown_2,
    spellid_3, spelltrigger_3, spellcharges_3, spellppmRate_3, spellcooldown_3, spellcategory_3, spellcategorycooldown_3,
    spellid_4, spelltrigger_4, spellcharges_4, spellppmRate_4, spellcooldown_4, spellcategory_4, spellcategorycooldown_4,
    spellid_5, spelltrigger_5, spellcharges_5, spellppmRate_5, spellcooldown_5, spellcategory_5, spellcategorycooldown_5,
    bonding, description, startquest, lockid, Material, RandomProperty, RandomSuffix,
    itemset, MaxDurability,
    socketColor_1, socketContent_1, socketColor_2, socketContent_2, socketColor_3, socketContent_3,
    socketBonus, GemProperties, RequiredDisenchantSkill, duration, ItemLimitCategory, HolidayId, DisenchantID
  FROM item_template
  WHERE entry > ?
  ORDER BY entry ASC
  LIMIT ?
`;

/** 读取 ItemDisplayInfo.dbc，建立 display_id → 小写裸图标名映射 */
export async function extractItemIcons(
  dbcSource: DbcSource,
): Promise<{ readonly iconsByDisplayId: Map<number, string>; readonly fingerprint: string }> {
  const opened = await dbcSource.open(ITEM_DISPLAY_INFO_LAYOUT);
  const { table, fingerprint } = opened;
  const iconsByDisplayId = new Map<number, string>();

  for (let row = 0; row < table.rowCount; row++) {
    const id = table.uint32(row, ITEM_DISPLAY_INFO_FIELDS.ID);
    const primary = table.string(row, ITEM_DISPLAY_INFO_FIELDS.INVENTORY_ICON_1).trim();
    const fallback = primary
      ? primary
      : table.string(row, ITEM_DISPLAY_INFO_FIELDS.INVENTORY_ICON_2).trim();
    if (fallback) {
      iconsByDisplayId.set(id, fallback.toLowerCase());
    }
  }

  return { iconsByDisplayId, fingerprint };
}

export async function extractItems(
  worldDb: WorldDbClient,
  dbcSource: DbcSource,
  options: ExtractItemsOptions = {},
): Promise<ItemExtractionResult> {
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const limit = options.limit;

  const anchorRows = await worldDb.query<AnchorRow>(
    'SELECT COUNT(*) AS cnt, COALESCE(MAX(entry), 0) AS max_entry FROM item_template',
  );
  const totalSourceCount = Number(anchorRows[0]?.cnt ?? 0);
  const maxEntry = Number(anchorRows[0]?.max_entry ?? 0);
  const sourceAnchor = `item_template:count=${totalSourceCount},max_entry=${maxEntry}`;

  const items: RawItemRow[] = [];
  let cursor = 0;

  for (;;) {
    const remaining = limit !== undefined ? limit - items.length : batchSize;
    if (remaining <= 0) break;
    const take = Math.min(batchSize, remaining);
    const batch = await worldDb.query<RawItemRow>(ITEM_TEMPLATE_SELECT, [cursor, take]);
    if (batch.length === 0) break;
    items.push(...batch);
    const last = batch[batch.length - 1];
    if (!last || batch.length < take) break;
    cursor = last.entry;
  }

  const maxFetchedId = items.length > 0 ? (items[items.length - 1]?.entry ?? 0) : 0;
  const localeRows =
    items.length === 0
      ? []
      : limit !== undefined
        ? await worldDb.query<RawItemLocaleRow>(
            `SELECT ID, Name, Description FROM item_template_locale WHERE locale = 'zhCN' AND ID <= ?`,
            [maxFetchedId],
          )
        : await worldDb.query<RawItemLocaleRow>(
            `SELECT ID, Name, Description FROM item_template_locale WHERE locale = 'zhCN'`,
          );

  const locales = new Map<number, ItemLocaleEntry>();
  for (const row of localeRows) {
    locales.set(row.ID, {
      nameZh: (row.Name ?? '').trim(),
      descriptionZh: (row.Description ?? '').trim(),
    });
  }

  const { iconsByDisplayId, fingerprint } = await extractItemIcons(dbcSource);

  return {
    items,
    locales,
    iconsByDisplayId,
    dbcFingerprint: `ItemDisplayInfo:${fingerprint}`,
    sourceAnchor,
    totalSourceCount,
  };
}
