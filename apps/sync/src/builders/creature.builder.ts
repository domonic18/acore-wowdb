import type { CreaturesTable } from '@acore-wowdb/db';
import {
  CREATURE_FLAGS_EXTRA,
  CREATURE_TYPE_FLAGS,
  npcDetailJsonSchema,
} from '@acore-wowdb/shared';

import type {
  CreatureDbcData,
  CreatureLocaleEntry,
  RawCreatureFields,
} from '../extractors/creature.extractor.js';
import { resolveCreatureFaction } from '../parsers/faction.js';
import { classifyCreatureVisibility } from '../parsers/visibility.js';

export type CreatureBuilderRow = RawCreatureFields;
export type CreatureRecord = CreaturesTable;

export interface CreatureBuildContext {
  readonly locales: ReadonlyMap<number, CreatureLocaleEntry>;
  readonly displayIdByCreatureId: ReadonlyMap<number, number>;
  readonly dbc: CreatureDbcData;
  readonly zoneIdByEntityId: ReadonlyMap<number, number>;
  /** 难度变体 entry → 其基础模板 entry（由 difficulty_entry_1..3 反向映射） */
  readonly baseCreatureIdByEntry: ReadonlyMap<number, number>;
  readonly entityIdsWithSpawn: ReadonlySet<number>;
}

const NAME_MAX = 160;
const ICON_MAX = 64;
const SMALLINT_UNSIGNED_MAX = 65535;
const TINYINT_UNSIGNED_MAX = 255;

function clamp(value: number, max: number): number {
  return Math.max(0, Math.min(max, Math.trunc(value)));
}

function toUnsigned(value: number): number {
  return Math.max(0, Math.trunc(value));
}

/** 由 difficulty_entry_1..3 反向建立「变体 → 基础模板」映射，多个基础模板时取 entry 较小者 */
export function buildBaseCreatureIdMap(rows: readonly CreatureBuilderRow[]): Map<number, number> {
  const map = new Map<number, number>();
  for (const row of rows) {
    for (const variantId of [
      row.difficulty_entry_1,
      row.difficulty_entry_2,
      row.difficulty_entry_3,
    ]) {
      if (variantId <= 0) continue;
      const known = map.get(variantId);
      if (known === undefined || row.entry < known) {
        map.set(variantId, row.entry);
      }
    }
  }
  return map;
}

export function buildCreatureRecord(
  row: CreatureBuilderRow,
  ctx: CreatureBuildContext,
): CreatureRecord {
  const nameEn = row.name.trim().slice(0, NAME_MAX);
  const locale = ctx.locales.get(row.entry);
  // 20.8% 的模板没有 zhCN 译文，回落英文；守卫仍要求 name_zh 非空
  const nameZh = (locale?.nameZh || nameEn || `Creature #${row.entry}`).slice(0, NAME_MAX);
  const subNameZh = (locale?.titleZh ?? '').slice(0, NAME_MAX);
  const subNameEn = (row.subname ?? '').trim().slice(0, NAME_MAX);

  const displayId = ctx.displayIdByCreatureId.get(row.entry) ?? null;
  const family = ctx.dbc.familyById.get(row.family);
  // 头像优先级：display info 的 PortraitTextureName → 家族 IconFile（本服合计覆盖率约 5%）
  const icon = (
    (displayId !== null ? ctx.dbc.portraitByDisplayId.get(displayId) : undefined) ??
    family?.icon ??
    ''
  ).slice(0, ICON_MAX);

  const isBoss = row.rank === 3 || (row.type_flags & CREATURE_TYPE_FLAGS.BOSS_MOB) !== 0;
  const hasSpawn = ctx.entityIdsWithSpawn.has(row.entry);
  const hasSource = hasSpawn || row.lootid > 0 || row.pickpocketloot > 0 || row.skinloot > 0;
  const visibility = classifyCreatureVisibility({
    name: nameZh,
    subName: subNameZh || subNameEn,
    hasSource,
    isTrigger: (row.flags_extra & CREATURE_FLAGS_EXTRA.TRIGGER) !== 0,
  });

  // creature_template.faction 是 FactionTemplate ID；阵营名取其所属 Faction.dbc 条目
  const faction = resolveCreatureFaction(row.faction, ctx.dbc.factionTemplates);
  const factionNameZh =
    ctx.dbc.factionNameById.get(ctx.dbc.factionTemplates.get(row.faction)?.factionId ?? 0) ?? '';

  const detailJson = npcDetailJsonSchema.parse({
    typeNameZh: ctx.dbc.typeNameById.get(row.type) ?? '',
    familyNameZh: family?.nameZh ?? '',
    unitClass: toUnsigned(row.unit_class),
    unitFlags: toUnsigned(row.unit_flags),
    unitFlags2: toUnsigned(row.unit_flags2),
    typeFlags: toUnsigned(row.type_flags),
    flagsExtra: toUnsigned(row.flags_extra),
    lootId: toUnsigned(row.lootid),
    pickpocketLootId: toUnsigned(row.pickpocketloot),
    skinLootId: toUnsigned(row.skinloot),
    minGold: toUnsigned(row.mingold),
    maxGold: toUnsigned(row.maxgold),
    healthModifier: Math.max(0, Number(row.HealthModifier)),
    manaModifier: Math.max(0, Number(row.ManaModifier)),
    armorModifier: Math.max(0, Number(row.ArmorModifier)),
    damageModifier: Math.max(0, Number(row.DamageModifier)),
    baseAttackTime: toUnsigned(row.BaseAttackTime),
    rangeAttackTime: toUnsigned(row.RangeAttackTime),
    speedWalk: Math.max(0, Number(row.speed_walk)),
    speedRun: Math.max(0, Number(row.speed_run)),
    factionNameZh,
    reaction: { alliance: faction.alliance, horde: faction.horde },
  });

  const difficultyIds = [
    row.difficulty_entry_1,
    row.difficulty_entry_2,
    row.difficulty_entry_3,
  ].filter((id) => id > 0);

  return {
    id: row.entry,
    name_zh: nameZh,
    name_en: nameEn,
    sub_name_zh: subNameZh,
    sub_name_en: subNameEn,
    icon,
    display_id: displayId,
    min_level: clamp(row.minlevel, SMALLINT_UNSIGNED_MAX),
    max_level: clamp(row.maxlevel, SMALLINT_UNSIGNED_MAX),
    rank_type: clamp(row.rank, TINYINT_UNSIGNED_MAX),
    creature_type: clamp(row.type, TINYINT_UNSIGNED_MAX),
    family_id: clamp(row.family, SMALLINT_UNSIGNED_MAX),
    faction_id: clamp(row.faction, SMALLINT_UNSIGNED_MAX),
    side: faction.side,
    npc_flags: toUnsigned(row.npcflag),
    zone_id: ctx.zoneIdByEntityId.get(row.entry) ?? null,
    base_creature_id: ctx.baseCreatureIdByEntry.get(row.entry) ?? null,
    difficulty_ids_json: difficultyIds,
    is_boss: isBoss ? 1 : 0,
    cu_flags: visibility.cuFlags,
    detail_json: detailJson,
  };
}

export function buildCreatureRecords(
  rows: readonly CreatureBuilderRow[],
  ctx: CreatureBuildContext,
): CreatureRecord[] {
  return rows.map((row) => buildCreatureRecord(row, ctx));
}
