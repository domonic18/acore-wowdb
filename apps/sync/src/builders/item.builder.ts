import type { ItemsTable } from '@acore-wowdb/db';
import {
  ITEM_FLAG_DEPRECATED,
  itemDetailJsonSchema,
  type ItemSocket,
  type ItemSpellSlot,
  type ItemStat,
  type ItemWeaponDamage,
} from '@acore-wowdb/shared';
import type { ItemLocaleEntry, RawItemFields } from '../extractors/item.extractor.js';
import { classifyVisibility } from '../parsers/visibility.js';

export type ItemBuilderRow = RawItemFields;
export type ItemRecord = ItemsTable;

const UNSIGNED_INT32_ALL = 0xffffffff;
const MAX_DPS = 99999.99;
const SMALLINT_MIN = -32768;
const SMALLINT_MAX = 32767;

function clampSmallInt(value: number): number {
  return Math.max(SMALLINT_MIN, Math.min(SMALLINT_MAX, Math.trunc(value)));
}

function toUnsignedMask(raw: number): number {
  return raw < 0 ? UNSIGNED_INT32_ALL : raw >>> 0;
}

function extractStats(row: ItemBuilderRow): {
  readonly statList: ItemStat[];
  readonly columns: Record<
    | 'stat_str'
    | 'stat_agi'
    | 'stat_sta'
    | 'stat_int'
    | 'stat_spi'
    | 'stat_sp'
    | 'stat_ap'
    | 'stat_crit'
    | 'stat_haste'
    | 'stat_hit'
    | 'stat_arp'
    | 'stat_resil',
    number
  >;
} {
  const columns = {
    stat_str: 0,
    stat_agi: 0,
    stat_sta: 0,
    stat_int: 0,
    stat_spi: 0,
    stat_sp: 0,
    stat_ap: 0,
    stat_crit: 0,
    stat_haste: 0,
    stat_hit: 0,
    stat_arp: 0,
    stat_resil: 0,
  };
  const pairs: readonly [number, number][] = [
    [row.stat_type1, row.stat_value1],
    [row.stat_type2, row.stat_value2],
    [row.stat_type3, row.stat_value3],
    [row.stat_type4, row.stat_value4],
    [row.stat_type5, row.stat_value5],
    [row.stat_type6, row.stat_value6],
    [row.stat_type7, row.stat_value7],
    [row.stat_type8, row.stat_value8],
    [row.stat_type9, row.stat_value9],
    [row.stat_type10, row.stat_value10],
  ];

  const statList: ItemStat[] = [];
  for (const [type, value] of pairs) {
    if (value === 0) continue;
    statList.push({ type, value: Math.trunc(value) });
    switch (type) {
      case 3:
        columns.stat_agi = clampSmallInt(columns.stat_agi + value);
        break;
      case 4:
        columns.stat_str = clampSmallInt(columns.stat_str + value);
        break;
      case 5:
        columns.stat_int = clampSmallInt(columns.stat_int + value);
        break;
      case 6:
        columns.stat_spi = clampSmallInt(columns.stat_spi + value);
        break;
      case 7:
        columns.stat_sta = clampSmallInt(columns.stat_sta + value);
        break;
      case 31:
        columns.stat_hit = clampSmallInt(columns.stat_hit + value);
        break;
      case 32:
        columns.stat_crit = clampSmallInt(columns.stat_crit + value);
        break;
      case 35:
        columns.stat_resil = clampSmallInt(columns.stat_resil + value);
        break;
      case 36:
        columns.stat_haste = clampSmallInt(columns.stat_haste + value);
        break;
      case 38:
        columns.stat_ap = clampSmallInt(columns.stat_ap + value);
        break;
      case 44:
        columns.stat_arp = clampSmallInt(columns.stat_arp + value);
        break;
      case 45:
        columns.stat_sp = clampSmallInt(columns.stat_sp + value);
        break;
      default:
        break;
    }
  }

  return { statList, columns };
}

function extractWeapon(row: ItemBuilderRow): {
  readonly dps: number | null;
  readonly weapon: { readonly damages: ItemWeaponDamage[]; readonly delay: number } | null;
} {
  const candidates: readonly [number, number, number][] = [
    [row.dmg_min1, row.dmg_max1, row.dmg_type1],
    [row.dmg_min2, row.dmg_max2, row.dmg_type2],
  ];
  const damages: ItemWeaponDamage[] = [];
  for (const [min, max, type] of candidates) {
    if (max <= 0 && min <= 0) continue;
    damages.push({
      min: Math.max(0, Number(min)),
      max: Math.max(0, Number(max)),
      type: Math.max(0, Math.min(6, type)),
    });
  }

  const delay = Math.max(0, row.delay);
  if (damages.length === 0) {
    return { dps: null, weapon: null };
  }

  let dps: number | null = null;
  if (delay > 0) {
    const avgPerHit = damages.reduce((sum, d) => sum + (d.min + d.max) / 2, 0);
    const rawDps = avgPerHit / (delay / 1000);
    dps = Math.round(Math.min(MAX_DPS, Math.max(0, rawDps)) * 100) / 100;
  }

  return { dps, weapon: { damages, delay } };
}

function extractSockets(row: ItemBuilderRow): ItemSocket[] {
  const raw: readonly [number, number][] = [
    [row.socketColor_1, row.socketContent_1],
    [row.socketColor_2, row.socketContent_2],
    [row.socketColor_3, row.socketContent_3],
  ];
  const sockets: ItemSocket[] = [];
  for (const [color, content] of raw) {
    if (color > 0) {
      sockets.push({ color, content: Math.max(0, content) });
    }
  }
  return sockets;
}

function extractSpells(row: ItemBuilderRow): ItemSpellSlot[] {
  const raw: readonly [number, number, number, number, number, number, number][] = [
    [
      row.spellid_1,
      row.spelltrigger_1,
      row.spellcharges_1,
      row.spellppmRate_1,
      row.spellcooldown_1,
      row.spellcategory_1,
      row.spellcategorycooldown_1,
    ],
    [
      row.spellid_2,
      row.spelltrigger_2,
      row.spellcharges_2,
      row.spellppmRate_2,
      row.spellcooldown_2,
      row.spellcategory_2,
      row.spellcategorycooldown_2,
    ],
    [
      row.spellid_3,
      row.spelltrigger_3,
      row.spellcharges_3,
      row.spellppmRate_3,
      row.spellcooldown_3,
      row.spellcategory_3,
      row.spellcategorycooldown_3,
    ],
    [
      row.spellid_4,
      row.spelltrigger_4,
      row.spellcharges_4,
      row.spellppmRate_4,
      row.spellcooldown_4,
      row.spellcategory_4,
      row.spellcategorycooldown_4,
    ],
    [
      row.spellid_5,
      row.spelltrigger_5,
      row.spellcharges_5,
      row.spellppmRate_5,
      row.spellcooldown_5,
      row.spellcategory_5,
      row.spellcategorycooldown_5,
    ],
  ];

  const spells: ItemSpellSlot[] = [];
  for (const [id, trigger, charges, ppmRate, cooldown, category, categoryCooldown] of raw) {
    if (id <= 0) continue;
    spells.push({
      id,
      trigger: Math.max(0, Math.min(6, trigger)),
      charges: Math.trunc(charges),
      ppmRate: Number(ppmRate),
      cooldown: Math.trunc(cooldown),
      category: Math.max(0, category),
      categoryCooldown: Math.trunc(categoryCooldown),
    });
  }
  return spells;
}

function extractResistances(row: ItemBuilderRow) {
  const res = {
    holy: Math.max(0, row.holy_res),
    fire: Math.max(0, row.fire_res),
    frost: Math.max(0, row.frost_res),
    nature: Math.max(0, row.nature_res),
    shadow: Math.max(0, row.shadow_res),
    arcane: Math.max(0, row.arcane_res),
  };
  const hasAny =
    res.holy > 0 ||
    res.fire > 0 ||
    res.frost > 0 ||
    res.nature > 0 ||
    res.shadow > 0 ||
    res.arcane > 0;
  return hasAny ? res : null;
}

export function buildItemRecord(
  row: ItemBuilderRow,
  locale: ItemLocaleEntry | undefined,
  iconsByDisplayId: ReadonlyMap<number, string>,
  sourceMask: number,
): ItemRecord {
  const nameEn = row.name.trim().slice(0, 160);
  const nameZh = (locale?.nameZh || nameEn || `Item #${row.entry}`).slice(0, 160);
  const descriptionEn = row.description.trim() || null;
  const descriptionZh = locale?.descriptionZh || null;
  const icon = (iconsByDisplayId.get(row.displayid) ?? '').slice(0, 64);

  const { statList, columns } = extractStats(row);
  const { dps, weapon } = extractWeapon(row);
  const visibility = classifyVisibility({
    name: nameZh,
    subName: nameEn,
    hasSource: sourceMask !== 0,
    // 客户端对弃用物不再展示获取途径；核心不强制拦截，但站内按运营口径从列表与搜索隐藏
    deprecated: (row.Flags & ITEM_FLAG_DEPRECATED) !== 0,
  });

  const detailJson = itemDetailJsonSchema.parse({
    buyPrice: Math.max(0, row.BuyPrice),
    buyCount: Math.max(0, row.BuyCount),
    sellPrice: Math.max(0, row.SellPrice),
    stackable: Math.max(0, row.stackable),
    maxCount: Math.max(-1, row.maxcount),
    containerSlots: Math.max(0, row.ContainerSlots),
    flags: Math.max(0, row.Flags),
    flagsExtra: Math.max(0, row.FlagsExtra),
    material: Math.max(-1, row.Material),
    maxDurability: Math.max(0, row.MaxDurability),
    durationMs: Math.max(0, row.duration),
    requiredSkillId: Math.max(0, row.RequiredSkill),
    requiredSkillRank: Math.max(0, row.RequiredSkillRank),
    requiredSpellId: Math.max(0, row.requiredspell),
    requiredHonorRank: Math.max(0, row.requiredhonorrank),
    requiredReputationFaction: Math.max(0, row.RequiredReputationFaction),
    requiredReputationRank: Math.max(-1, row.RequiredReputationRank),
    requiredDisenchantSkill: Math.max(-1, row.RequiredDisenchantSkill),
    disenchantId: Math.max(0, row.DisenchantID),
    lockId: Math.max(0, row.lockid),
    startQuestId: Math.max(0, row.startquest),
    itemLimitCategoryId: Math.max(0, row.ItemLimitCategory),
    holidayId: Math.max(0, row.HolidayId),
    randomPropertyId: Math.max(-1, row.RandomProperty),
    randomSuffixId: Math.max(0, row.RandomSuffix),
    gemPropertiesId: Math.max(0, row.GemProperties),
    socketBonusSpellId: Math.max(0, row.socketBonus),
    sockets: extractSockets(row),
    spells: extractSpells(row),
    statList,
    weapon,
    resistances: extractResistances(row),
  });

  return {
    id: row.entry,
    name_zh: nameZh,
    name_en: nameEn,
    description_zh: descriptionZh,
    description_en: descriptionEn,
    icon,
    display_id: Math.max(0, row.displayid),
    quality: Math.max(0, Math.min(7, row.Quality)),
    item_class: Math.max(0, row.class),
    item_subclass: Math.max(0, row.subclass),
    inventory_type: Math.max(0, row.InventoryType),
    item_level: Math.max(0, row.ItemLevel),
    required_level: Math.max(0, row.RequiredLevel),
    bonding: Math.max(0, row.bonding),
    allowable_class_mask: toUnsignedMask(row.AllowableClass),
    allowable_race_mask: toUnsignedMask(row.AllowableRace),
    item_set_id: row.itemset > 0 ? row.itemset : null,
    source_mask: sourceMask >>> 0,
    armor: Math.max(0, row.armor),
    dps,
    delay: Math.max(0, row.delay),
    ...columns,
    cu_flags: visibility.cuFlags,
    detail_json: detailJson,
  };
}

export function buildItemRecords(
  rows: readonly ItemBuilderRow[],
  locales: ReadonlyMap<number, ItemLocaleEntry>,
  iconsByDisplayId: ReadonlyMap<number, string>,
  sourceMaskByItemId: ReadonlyMap<number, number>,
): ItemRecord[] {
  return rows.map((row) =>
    buildItemRecord(
      row,
      locales.get(row.entry),
      iconsByDisplayId,
      sourceMaskByItemId.get(row.entry) ?? 0,
    ),
  );
}
