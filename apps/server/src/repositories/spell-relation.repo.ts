import type { JsonValue, SpellRelationType } from '@acore-wowdb/db';
import type {
  ItemSpells,
  NpcTrains,
  SpellItemRef,
  SpellNpcRef,
  SpellRef,
  SpellRelated,
  TrainerNpc,
  TrainerSpell,
} from '@acore-wowdb/shared';
import { sql } from 'kysely';

import { getDb } from '../db/kysely.js';
import {
  findItemRefBases,
  findNpcRefs,
  findSpellRefs,
  toSpellRef,
  type SpellItemRefBase,
  type SpellRefRow,
} from './spell.repo.js';
import { parsePositiveIdList, uniquePositive } from './sql-helpers.js';

export interface SpellRelationRow {
  readonly relation_type: SpellRelationType;
  readonly ref_id: number;
  readonly extra_json: JsonValue | null;
}

export interface SpellInverseRelationRow {
  readonly spell_id: number;
  readonly relation_type: SpellRelationType;
}

export interface SpellTalentInfo {
  readonly talentId: number;
  readonly tabId: number;
  readonly tier: number;
  readonly column: number;
  /** 各等级法术 ID（长度即最高等级） */
  readonly rankSpellIds: readonly number[];
  readonly tabNameZh: string;
  readonly tabNameEn: string;
}

export interface SpellTrainerRow {
  readonly creature_id: number;
  readonly trainer_type: number;
  readonly spell_cost: number;
  readonly req_skill_id: number;
  readonly req_skill_value: number;
  readonly req_level: number;
  readonly req_abilities_json: JsonValue | null;
  readonly npc_name_zh: string;
  readonly npc_name_en: string;
  readonly npc_sub_name_zh: string;
  readonly npc_min_level: number;
  readonly npc_max_level: number;
  readonly npc_rank_type: number;
}

export interface SpellRelatedParts {
  readonly ownRelations: readonly SpellRelationRow[];
  readonly inverseRelations: readonly SpellInverseRelationRow[];
  readonly itemRefs: ReadonlyMap<number, SpellItemRefBase>;
  readonly npcRefs: ReadonlyMap<number, SpellNpcRef>;
  readonly spellRefs: ReadonlyMap<number, SpellRef>;
  readonly trainers: readonly SpellTrainerRow[];
  readonly talent: SpellTalentInfo | null;
}

const INVERSE_RELATION_TYPES: readonly SpellRelationType[] = ['trigger', 'teach'];

function findOwnRelations(spellId: number) {
  return getDb()
    .selectFrom('wowdb_spell_relations')
    .select(['relation_type', 'ref_id', 'extra_json'])
    .where('spell_id', '=', spellId)
    .execute();
}

function findInverseRelations(refId: number) {
  return getDb()
    .selectFrom('wowdb_spell_relations')
    .select(['spell_id', 'relation_type'])
    .where('relation_type', 'in', [...INVERSE_RELATION_TYPES])
    .where('ref_id', '=', refId)
    .execute();
}

function findTrainersOfSpell(spellId: number) {
  return getDb()
    .selectFrom('wowdb_trainers as trainer')
    .innerJoin('wowdb_creatures as npc', 'npc.id', 'trainer.creature_id')
    .select([
      'trainer.creature_id',
      'trainer.trainer_type',
      'trainer.spell_cost',
      'trainer.req_skill_id',
      'trainer.req_skill_value',
      'trainer.req_level',
      'trainer.req_abilities_json',
      'npc.name_zh as npc_name_zh',
      'npc.name_en as npc_name_en',
      'npc.sub_name_zh as npc_sub_name_zh',
      'npc.min_level as npc_min_level',
      'npc.max_level as npc_max_level',
      'npc.rank_type as npc_rank_type',
    ])
    .where('trainer.spell_id', '=', spellId)
    .orderBy('trainer.spell_cost', 'asc')
    .orderBy('trainer.creature_id', 'asc')
    .execute();
}

async function findTalent(talentId: number): Promise<SpellTalentInfo | null> {
  const row = await getDb()
    .selectFrom('wowdb_talents as talent')
    .innerJoin('wowdb_talent_tabs as tab', 'tab.id', 'talent.tab_id')
    .select([
      'talent.id',
      'talent.tab_id',
      'talent.row_index',
      'talent.col_index',
      'talent.rank_spell_ids_json',
      'tab.name_zh as tab_name_zh',
      'tab.name_en as tab_name_en',
    ])
    .where('talent.id', '=', talentId)
    .executeTakeFirst();
  if (!row) return null;
  return {
    talentId: row.id,
    tabId: row.tab_id,
    tier: row.row_index,
    column: row.col_index,
    rankSpellIds: parsePositiveIdList(row.rank_spell_ids_json),
    tabNameZh: row.tab_name_zh,
    tabNameEn: row.tab_name_en,
  };
}

export async function findSpellRelatedParts(spellId: number): Promise<SpellRelatedParts> {
  const [ownRelations, inverseRelations, trainers] = await Promise.all([
    findOwnRelations(spellId),
    findInverseRelations(spellId),
    findTrainersOfSpell(spellId),
  ]);

  const talentRelation = ownRelations.find((rel) => rel.relation_type === 'talent');
  const talent = talentRelation ? await findTalent(talentRelation.ref_id) : null;

  const idsOf = (types: readonly SpellRelationType[]): number[] =>
    uniquePositive(
      ownRelations.filter((rel) => types.includes(rel.relation_type)).map((rel) => rel.ref_id),
    );
  const itemIds = idsOf(['item_trigger', 'item_teach']);
  const npcIds = idsOf(['npc_cast']);
  const spellIds = uniquePositive([
    ...idsOf(['trigger', 'teach']),
    ...inverseRelations.map((rel) => rel.spell_id),
    talent?.rankSpellIds[0],
  ]);

  const [itemRefs, npcRefs, spellRefs] = await Promise.all([
    findItemRefBases(itemIds),
    findNpcRefs(npcIds),
    findSpellRefs(spellIds),
  ]);

  return { ownRelations, inverseRelations, itemRefs, npcRefs, spellRefs, trainers, talent };
}

const ITEM_SPELL_TRIGGER_LEARN = 6;
const TAUGHT_BY_ITEMS_MAX = 20;
const TAUGHT_BY_SPELLS_MAX = 20;
const TEACHES_MAX = 10;
const TRIGGERS_MAX = 10;
const TRIGGERED_BY_MAX = 50;
const TRIGGERED_BY_ITEMS_MAX = 100;
const CAST_BY_NPCS_MAX = 100;
const TAUGHT_BY_TRAINERS_MAX = 50;
const NPC_TRAIN_SPELLS_MAX = 400;
const ITEM_TEACHES_MAX = 5;
const TALENT_MAX_RANK = 10;

/** 关系行 extra_json 里的非负整数字段（槽位触发类型等）；非法 JSON / 非对象 / 负数一律回退 */
function readExtraNumber(extra: JsonValue | null, key: string, fallback: number): number {
  let parsed: unknown = extra;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return fallback;
    }
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;
  const value = (parsed as Record<string, unknown>)[key];
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : fallback;
}

export function assembleSpellRelated(parts: SpellRelatedParts): SpellRelated {
  const { ownRelations, inverseRelations, itemRefs, npcRefs, spellRefs, trainers, talent } = parts;

  const itemRefsOfType = (type: 'item_trigger' | 'item_teach'): SpellItemRef[] => {
    const result: SpellItemRef[] = [];
    const seen = new Set<number>();
    for (const rel of ownRelations) {
      if (rel.relation_type !== type || seen.has(rel.ref_id)) continue;
      const base = itemRefs.get(rel.ref_id);
      if (!base) continue;
      seen.add(rel.ref_id);
      result.push({
        ...base,
        trigger:
          type === 'item_teach'
            ? ITEM_SPELL_TRIGGER_LEARN
            : readExtraNumber(rel.extra_json, 'trigger', 0),
      });
    }
    return result.sort((a, b) => a.id - b.id);
  };

  const spellRefsOfType = (type: 'trigger' | 'teach'): SpellRef[] => {
    const result: SpellRef[] = [];
    const seen = new Set<number>();
    for (const rel of ownRelations) {
      if (rel.relation_type !== type || seen.has(rel.ref_id)) continue;
      const ref = spellRefs.get(rel.ref_id);
      if (!ref) continue;
      seen.add(rel.ref_id);
      result.push(ref);
    }
    return result.sort((a, b) => a.id - b.id);
  };

  const inverseSpellRefsOfType = (type: 'trigger' | 'teach'): SpellRef[] => {
    const result: SpellRef[] = [];
    const seen = new Set<number>();
    for (const rel of inverseRelations) {
      if (rel.relation_type !== type || seen.has(rel.spell_id)) continue;
      const ref = spellRefs.get(rel.spell_id);
      if (!ref) continue;
      seen.add(rel.spell_id);
      result.push(ref);
    }
    return result.sort((a, b) => a.id - b.id);
  };

  const castByNpcs: SpellRelated['castByNpcs'] = [];
  const castSeen = new Set<number>();
  for (const rel of ownRelations) {
    if (rel.relation_type !== 'npc_cast' || castSeen.has(rel.ref_id)) continue;
    const ref = npcRefs.get(rel.ref_id);
    if (!ref) continue;
    castSeen.add(rel.ref_id);
    castByNpcs.push(ref);
  }
  castByNpcs.sort((a, b) => a.id - b.id);

  const taughtByTrainers: TrainerNpc[] = trainers.map((row) => ({
    id: row.creature_id,
    nameZh: row.npc_name_zh,
    nameEn: row.npc_name_en,
    subNameZh: row.npc_sub_name_zh,
    minLevel: row.npc_min_level,
    maxLevel: row.npc_max_level,
    rankType: row.npc_rank_type,
    trainerType: row.trainer_type,
    cost: row.spell_cost,
    reqSkillId: row.req_skill_id,
    reqSkillValue: row.req_skill_value,
    reqLevel: row.req_level,
    reqAbilities: parsePositiveIdList(row.req_abilities_json),
  }));

  let talentOut: SpellRelated['talent'] = null;
  if (talent) {
    const firstRank = talent.rankSpellIds[0];
    const firstRef = firstRank === undefined ? undefined : spellRefs.get(firstRank);
    talentOut = {
      talentId: talent.talentId,
      nameZh: firstRef?.nameZh ?? '',
      nameEn: firstRef?.nameEn ?? '',
      tabId: talent.tabId,
      tabNameZh: talent.tabNameZh,
      tabNameEn: talent.tabNameEn,
      tier: talent.tier,
      column: talent.column,
      maxRank: Math.min(TALENT_MAX_RANK, talent.rankSpellIds.length),
    };
  }

  return {
    triggeredByItems: itemRefsOfType('item_trigger').slice(0, TRIGGERED_BY_ITEMS_MAX),
    taughtByItems: itemRefsOfType('item_teach').slice(0, TAUGHT_BY_ITEMS_MAX),
    taughtBySpells: inverseSpellRefsOfType('teach').slice(0, TAUGHT_BY_SPELLS_MAX),
    teaches: spellRefsOfType('teach').slice(0, TEACHES_MAX),
    triggers: spellRefsOfType('trigger').slice(0, TRIGGERS_MAX),
    triggeredBy: inverseSpellRefsOfType('trigger').slice(0, TRIGGERED_BY_MAX),
    castByNpcs: castByNpcs.slice(0, CAST_BY_NPCS_MAX),
    taughtByTrainers: taughtByTrainers.slice(0, TAUGHT_BY_TRAINERS_MAX),
    talent: talentOut,
  };
}

export interface NpcTrainRow extends SpellRefRow {
  readonly skill_line_id: number;
  readonly trainer_type: number;
  readonly requirement: number;
  readonly greeting_zh: string;
  readonly spell_cost: number;
  readonly req_skill_id: number;
  readonly req_skill_value: number;
  readonly req_level: number;
  readonly req_abilities_json: JsonValue | null;
}

/** 训练师货架：训练师行 ⋈ 法术（同一训练师各行的 trainer_type / requirement / greeting 重复，接口取首行） */
export async function findNpcTrainsRows(creatureId: number): Promise<NpcTrainRow[]> {
  return getDb()
    .selectFrom('wowdb_trainers as trainer')
    .innerJoin('wowdb_spells as spell', 'spell.id', 'trainer.spell_id')
    .select([
      'spell.id',
      'spell.name_zh',
      'spell.name_en',
      'spell.rank_zh',
      'spell.icon',
      'spell.category_type',
      'spell.school_mask',
      'spell.spell_level',
      'spell.skill_line_id',
      'trainer.trainer_type',
      'trainer.requirement',
      'trainer.greeting_zh',
      'trainer.spell_cost',
      'trainer.req_skill_id',
      'trainer.req_skill_value',
      'trainer.req_level',
      'trainer.req_abilities_json',
    ])
    .where('trainer.creature_id', '=', creatureId)
    .orderBy('spell.spell_level', 'asc')
    .orderBy('spell.id', 'asc')
    .execute();
}

export function assembleNpcTrains(rows: readonly NpcTrainRow[]): NpcTrains {
  const first = rows[0];
  const spells: TrainerSpell[] = rows.slice(0, NPC_TRAIN_SPELLS_MAX).map((row) => ({
    ...toSpellRef(row),
    skillLineId: row.skill_line_id,
    cost: row.spell_cost,
    reqSkillId: row.req_skill_id,
    reqSkillValue: row.req_skill_value,
    reqLevel: row.req_level,
    reqAbilities: parsePositiveIdList(row.req_abilities_json),
  }));
  return {
    trainerType: first ? first.trainer_type : null,
    requirement: first ? first.requirement : 0,
    greetingZh: first ? first.greeting_zh : '',
    spells,
  };
}

/** NPC 可施放法术：spell_relations relation_type='npc_cast' 且 ref_id = creatureId */
export async function findNpcCastSpells(creatureId: number): Promise<SpellRef[]> {
  const rows = await getDb()
    .selectFrom('wowdb_spell_relations as rel')
    .innerJoin('wowdb_spells as spell', 'spell.id', 'rel.spell_id')
    .select([
      'spell.id',
      'spell.name_zh',
      'spell.name_en',
      'spell.rank_zh',
      'spell.icon',
      'spell.category_type',
      'spell.school_mask',
      'spell.spell_level',
    ])
    .where('rel.relation_type', '=', 'npc_cast')
    .where('rel.ref_id', '=', creatureId)
    .orderBy('spell.id', 'asc')
    .execute();
  return rows.map(toSpellRef);
}

export interface ItemSpellRelationRow {
  readonly relation_type: SpellRelationType;
  readonly extra_json: JsonValue | null;
  readonly spell: SpellRefRow | null;
}

/** 物品法术槽：item_trigger（施放）与 item_teach（教会）关系，ref_id = 物品 */
export async function findItemSpellRelations(itemId: number): Promise<ItemSpellRelationRow[]> {
  const rows = await getDb()
    .selectFrom('wowdb_spell_relations as rel')
    .leftJoin('wowdb_spells as spell', 'spell.id', 'rel.spell_id')
    .select([
      'rel.relation_type',
      'rel.extra_json',
      'spell.id',
      'spell.name_zh',
      'spell.name_en',
      'spell.rank_zh',
      'spell.icon',
      'spell.category_type',
      'spell.school_mask',
      'spell.spell_level',
    ])
    .where('rel.ref_id', '=', itemId)
    .where('rel.relation_type', 'in', ['item_trigger', 'item_teach'])
    // 左连接未命中线上法术的槽位在前（PG 的 ASC 默认 NULLS LAST，与 MySQL 口径相反）
    .orderBy(sql`spell.id ASC NULLS FIRST`)
    .execute();

  return rows.map((row) => ({
    relation_type: row.relation_type,
    extra_json: row.extra_json,
    spell:
      row.id === null
        ? null
        : {
            id: row.id,
            name_zh: row.name_zh ?? '',
            name_en: row.name_en ?? '',
            rank_zh: row.rank_zh ?? '',
            icon: row.icon ?? '',
            category_type: row.category_type ?? 0,
            school_mask: row.school_mask ?? 0,
            spell_level: row.spell_level ?? 0,
          },
  }));
}

export function assembleItemSpells(rows: readonly ItemSpellRelationRow[]): ItemSpells {
  const casts: ItemSpells['casts'] = [];
  const teaches: SpellRef[] = [];
  for (const row of rows) {
    const spell = row.spell ? toSpellRef(row.spell) : null;
    if (row.relation_type === 'item_teach') {
      if (spell) teaches.push(spell);
    } else {
      casts.push({ trigger: readExtraNumber(row.extra_json, 'trigger', 0), spell });
    }
  }
  return { casts, teaches: teaches.slice(0, ITEM_TEACHES_MAX) };
}
