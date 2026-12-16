import type { RowDataPacket } from 'mysql2/promise';

import type { FactionTemplateEntry } from '../parsers/faction.js';
import type { DbcSource } from './dbc/dbc-source.js';
import {
  CREATURE_DISPLAY_INFO_FIELDS,
  CREATURE_DISPLAY_INFO_LAYOUT,
  CREATURE_FAMILY_FIELDS,
  CREATURE_FAMILY_LAYOUT,
  CREATURE_TYPE_FIELDS,
  CREATURE_TYPE_LAYOUT,
  FACTION_FIELDS,
  FACTION_LAYOUT,
  FACTION_TEMPLATE_FIELDS,
  FACTION_TEMPLATE_LAYOUT,
} from './dbc/layouts.js';
import type { WorldDbClient } from './world-db.js';

export interface RawCreatureFields {
  entry: number;
  name: string;
  subname: string | null;
  minlevel: number;
  maxlevel: number;
  rank: number;
  type: number;
  family: number;
  faction: number;
  npcflag: number;
  unit_class: number;
  unit_flags: number;
  unit_flags2: number;
  type_flags: number;
  flags_extra: number;
  lootid: number;
  pickpocketloot: number;
  skinloot: number;
  mingold: number;
  maxgold: number;
  HealthModifier: number;
  ManaModifier: number;
  ArmorModifier: number;
  DamageModifier: number;
  BaseAttackTime: number;
  RangeAttackTime: number;
  speed_walk: number;
  speed_run: number;
  difficulty_entry_1: number;
  difficulty_entry_2: number;
  difficulty_entry_3: number;
}

export type RawCreatureRow = RawCreatureFields & RowDataPacket;

interface RawCreatureLocaleRow extends RowDataPacket {
  entry: number;
  Name: string | null;
  Title: string | null;
}

interface RawCreatureModelRow extends RowDataPacket {
  CreatureID: number;
  Idx: number;
  CreatureDisplayID: number;
}

interface AnchorRow extends RowDataPacket {
  cnt: number;
  max_entry: number;
}

export interface CreatureLocaleEntry {
  readonly nameZh: string;
  readonly titleZh: string;
}

export interface CreatureFamilyEntry {
  readonly nameZh: string;
  /** 已剥离 `Interface\Icons\` 前缀并转小写的裸图标名 */
  readonly icon: string;
}

export interface CreatureDbcData {
  readonly portraitByDisplayId: ReadonlyMap<number, string>;
  readonly familyById: ReadonlyMap<number, CreatureFamilyEntry>;
  readonly typeNameById: ReadonlyMap<number, string>;
  /** FactionTemplate.dbc：creature_template.faction → 阵营模板（掩码 / 敌友列表） */
  readonly factionTemplates: ReadonlyMap<number, FactionTemplateEntry>;
  /** Faction.dbc：factionId → zhCN 名（暴风城 / 河爪豺狼人 …），无阵营为空 */
  readonly factionNameById: ReadonlyMap<number, string>;
}

export interface ExtractCreaturesOptions {
  readonly limit?: number;
  readonly batchSize?: number;
}

export interface CreatureExtractionResult {
  readonly creatures: RawCreatureRow[];
  readonly locales: ReadonlyMap<number, CreatureLocaleEntry>;
  /** 每个模板取 Idx 最小（最常见）的模型 */
  readonly displayIdByCreatureId: ReadonlyMap<number, number>;
  readonly dbc: CreatureDbcData;
  readonly dbcFingerprint: string;
  readonly sourceAnchor: string;
  readonly totalSourceCount: number;
}

const DEFAULT_BATCH_SIZE = 5000;

/** 指纹列宽 64，五个文件各取前 8 位十六进制（5 × 12 − 1 = 59），保证整体不截断 */
const FINGERPRINT_WIDTH = 8;

const CREATURE_TEMPLATE_SELECT = `
  SELECT
    entry, name, subname, minlevel, maxlevel, \`rank\`, type, family, faction, npcflag,
    unit_class, unit_flags, unit_flags2, type_flags, flags_extra,
    lootid, pickpocketloot, skinloot, mingold, maxgold,
    HealthModifier, ManaModifier, ArmorModifier, DamageModifier,
    BaseAttackTime, RangeAttackTime, speed_walk, speed_run,
    difficulty_entry_1, difficulty_entry_2, difficulty_entry_3
  FROM creature_template
  WHERE entry > ?
  ORDER BY entry ASC
  LIMIT ?
`;

const INTERFACE_ICON_PREFIX = /^interface\\icons\\/i;

/** DBC 图标名统一为裸名小写（资产管线按 `Interface\Icons\<name>.blp` 寻址） */
function normalizeIconName(raw: string): string {
  return raw.trim().replace(INTERFACE_ICON_PREFIX, '').toLowerCase();
}

/**
 * 读取生物相关的五个 DBC：头像（PortraitTextureName / 家族 IconFile）、类型 / 家族中文名与阵营模板。
 * 本服 DBC 为 locale 展开版，仅 zhCN 字段有值。
 */
export async function extractCreatureDbc(dbcSource: DbcSource): Promise<{
  readonly data: CreatureDbcData;
  readonly fingerprint: string;
}> {
  const [displayInfo, family, type, factionTemplate, faction] = await Promise.all([
    dbcSource.open(CREATURE_DISPLAY_INFO_LAYOUT),
    dbcSource.open(CREATURE_FAMILY_LAYOUT),
    dbcSource.open(CREATURE_TYPE_LAYOUT),
    dbcSource.open(FACTION_TEMPLATE_LAYOUT),
    dbcSource.open(FACTION_LAYOUT),
  ]);

  const portraitByDisplayId = new Map<number, string>();
  for (let row = 0; row < displayInfo.table.rowCount; row++) {
    const name = normalizeIconName(
      displayInfo.table.string(row, CREATURE_DISPLAY_INFO_FIELDS.PORTRAIT_TEXTURE_NAME),
    );
    if (name) {
      portraitByDisplayId.set(displayInfo.table.uint32(row, CREATURE_DISPLAY_INFO_FIELDS.ID), name);
    }
  }

  const familyById = new Map<number, CreatureFamilyEntry>();
  for (let row = 0; row < family.table.rowCount; row++) {
    familyById.set(family.table.uint32(row, CREATURE_FAMILY_FIELDS.ID), {
      nameZh: family.table.string(row, CREATURE_FAMILY_FIELDS.NAME_ZH_CN).trim(),
      icon: normalizeIconName(family.table.string(row, CREATURE_FAMILY_FIELDS.ICON_FILE)),
    });
  }

  const typeNameById = new Map<number, string>();
  for (let row = 0; row < type.table.rowCount; row++) {
    typeNameById.set(
      type.table.uint32(row, CREATURE_TYPE_FIELDS.ID),
      type.table.string(row, CREATURE_TYPE_FIELDS.NAME_ZH_CN).trim(),
    );
  }

  // 敌 / 友阵营列表各 4 槽，0 为空槽
  const list = (row: number, firstField: number): number[] =>
    [0, 1, 2, 3]
      .map((slot) => factionTemplate.table.uint32(row, firstField + slot))
      .filter((value) => value !== 0);

  const factionTemplates = new Map<number, FactionTemplateEntry>();
  for (let row = 0; row < factionTemplate.table.rowCount; row++) {
    const id = factionTemplate.table.uint32(row, FACTION_TEMPLATE_FIELDS.ID);
    factionTemplates.set(id, {
      id,
      factionId: factionTemplate.table.uint32(row, FACTION_TEMPLATE_FIELDS.FACTION),
      ourMask: factionTemplate.table.uint32(row, FACTION_TEMPLATE_FIELDS.OUR_MASK),
      friendlyMask: factionTemplate.table.uint32(row, FACTION_TEMPLATE_FIELDS.FRIENDLY_MASK),
      hostileMask: factionTemplate.table.uint32(row, FACTION_TEMPLATE_FIELDS.HOSTILE_MASK),
      enemyFactions: list(row, FACTION_TEMPLATE_FIELDS.ENEMY_FACTION_1),
      friendFactions: list(row, FACTION_TEMPLATE_FIELDS.FRIEND_FACTION_1),
    });
  }

  const factionNameById = new Map<number, string>();
  for (let row = 0; row < faction.table.rowCount; row++) {
    const name = faction.table.string(row, FACTION_FIELDS.NAME_ZH_CN).trim();
    if (name) factionNameById.set(faction.table.uint32(row, FACTION_FIELDS.ID), name);
  }

  const fingerprint = [
    `CDI:${displayInfo.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
    `CF:${family.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
    `CT:${type.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
    `FT:${factionTemplate.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
    `FC:${faction.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
  ].join(',');

  return {
    data: { portraitByDisplayId, familyById, typeNameById, factionTemplates, factionNameById },
    fingerprint,
  };
}

export async function extractCreatures(
  worldDb: WorldDbClient,
  dbcSource: DbcSource,
  options: ExtractCreaturesOptions = {},
): Promise<CreatureExtractionResult> {
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const limit = options.limit;

  const anchorRows = await worldDb.query<AnchorRow>(
    'SELECT COUNT(*) AS cnt, COALESCE(MAX(entry), 0) AS max_entry FROM creature_template',
  );
  const totalSourceCount = Number(anchorRows[0]?.cnt ?? 0);
  const maxEntry = Number(anchorRows[0]?.max_entry ?? 0);
  const sourceAnchor = `creature_template:count=${totalSourceCount},max_entry=${maxEntry}`;

  const creatures: RawCreatureRow[] = [];
  let cursor = 0;

  for (;;) {
    const remaining = limit !== undefined ? limit - creatures.length : batchSize;
    if (remaining <= 0) break;
    const take = Math.min(batchSize, remaining);
    const batch = await worldDb.query<RawCreatureRow>(CREATURE_TEMPLATE_SELECT, [cursor, take]);
    if (batch.length === 0) break;
    creatures.push(...batch);
    const last = batch[batch.length - 1];
    if (!last || batch.length < take) break;
    cursor = last.entry;
  }

  const maxFetchedId = creatures.length > 0 ? (creatures[creatures.length - 1]?.entry ?? 0) : 0;
  const localeSql =
    limit !== undefined
      ? `SELECT entry, Name, Title FROM creature_template_locale WHERE locale = 'zhCN' AND entry <= ?`
      : `SELECT entry, Name, Title FROM creature_template_locale WHERE locale = 'zhCN'`;
  const modelSql =
    limit !== undefined
      ? `SELECT CreatureID, Idx, CreatureDisplayID FROM creature_template_model WHERE CreatureID <= ?`
      : `SELECT CreatureID, Idx, CreatureDisplayID FROM creature_template_model`;
  const params = limit !== undefined ? [maxFetchedId] : [];

  const [localeRows, modelRows] = await Promise.all([
    creatures.length === 0
      ? Promise.resolve([])
      : worldDb.query<RawCreatureLocaleRow>(localeSql, params),
    creatures.length === 0
      ? Promise.resolve([])
      : worldDb.query<RawCreatureModelRow>(modelSql, params),
  ]);

  const locales = new Map<number, CreatureLocaleEntry>();
  for (const row of localeRows) {
    locales.set(row.entry, {
      nameZh: (row.Name ?? '').trim(),
      titleZh: (row.Title ?? '').trim(),
    });
  }

  // 同一模板可有多个随机模型，取 Idx 最小者作为代表（与客户端默认显示一致）
  const displayIdByCreatureId = new Map<number, number>();
  const idxByCreatureId = new Map<number, number>();
  for (const row of modelRows) {
    const knownIdx = idxByCreatureId.get(row.CreatureID);
    if (knownIdx === undefined || row.Idx < knownIdx) {
      idxByCreatureId.set(row.CreatureID, row.Idx);
      displayIdByCreatureId.set(row.CreatureID, row.CreatureDisplayID);
    }
  }

  const { data: dbc, fingerprint } = await extractCreatureDbc(dbcSource);

  return {
    creatures,
    locales,
    displayIdByCreatureId,
    dbc,
    dbcFingerprint: fingerprint,
    sourceAnchor,
    totalSourceCount,
  };
}
