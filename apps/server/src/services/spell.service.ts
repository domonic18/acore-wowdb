import type { JsonValue } from '@acore-wowdb/db';
import type {
  ItemRecipes,
  ItemSpells,
  MountListQuery,
  MountSummary,
  NpcTrains,
  PaginatedResult,
  PaginationQuery,
  Recipe,
  RecipeReagent,
  RecipeRef,
  SpellDetail,
  SpellEffect,
  SpellItemRef,
  SpellListQuery,
  SpellRef,
  SpellRelated,
  SpellSummary,
  TrainerNpc,
  TrainerSpell,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as spellRepo from '../repositories/spell.repo.js';
import {
  parseSpellDetail,
  toSpellRef,
  toSpellSummary,
  type ItemSpellRelationRow,
  type MountLookup,
  type NpcTrainRow,
  type RecipeRow,
  type RecipeSearchInput,
  type RecipeSearchRow,
  type SpellDetailParts,
  type SpellRelatedParts,
} from '../repositories/spell.repo.js';
import { parsePositiveIdList } from '../repositories/sql-helpers.js';
import { getOrSetCached } from './cache.service.js';
import { getItemDetail } from './item.service.js';
import { getNpcDetail } from './npc.service.js';
import { getEntityPreviews } from './preview.service.js';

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
const ITEM_CRAFTED_BY_MAX = 20;
const ITEM_REAGENT_FOR_MAX = 100;
const ITEM_TEACHES_MAX = 5;
const TALENT_MAX_RANK = 10;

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

export function assembleSpellDetail(parts: SpellDetailParts): SpellDetail {
  const detail = parseSpellDetail(parts.row);
  const effects: SpellEffect[] = detail.effects.map((effect) => {
    const itemBase = effect.itemId > 0 ? parts.itemRefs.get(effect.itemId) : undefined;
    const creature = effect.creatureId > 0 ? parts.npcRefs.get(effect.creatureId) : undefined;
    const triggerSpell =
      effect.triggerSpellId > 0 ? parts.spellRefs.get(effect.triggerSpellId) : undefined;
    return {
      ...effect,
      item: itemBase
        ? {
            id: itemBase.id,
            nameZh: itemBase.nameZh,
            nameEn: itemBase.nameEn,
            icon: itemBase.icon,
            quality: itemBase.quality,
          }
        : null,
      creature: creature
        ? { id: creature.id, nameZh: creature.nameZh, nameEn: creature.nameEn }
        : null,
      triggerSpell: triggerSpell ?? null,
    };
  });

  const reagents = detail.reagents.map((reagent) => {
    const base = parts.itemRefs.get(reagent.itemId);
    return {
      itemId: reagent.itemId,
      count: reagent.count,
      nameZh: base?.nameZh ?? '',
      nameEn: base?.nameEn ?? '',
      icon: base?.icon ?? '',
      quality: base?.quality ?? -1,
    };
  });

  return {
    ...toSpellSummary(parts.row, parts.trainingCost),
    descriptionRawZh: parts.row.description_raw_zh ?? '',
    descriptionParsedZh: parts.row.description_parsed_zh ?? '',
    auraParsedZh: parts.row.aura_parsed_zh ?? '',
    detail,
    effects,
    reagents,
    previews: [],
  };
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

function toRecipeRef(row: RecipeRow): RecipeRef {
  return {
    ...toSpellRef(row),
    skillLineId: row.skill_line_id,
    skillLineNameZh: row.skill_line_name_zh ?? '',
    skillLineNameEn: row.skill_line_name_en ?? '',
    reqSkillValue: row.req_skill_value,
    productItemId: row.product_item_id,
    productCount: row.product_count,
    orangeLevel: row.orange_level,
    yellowLevel: row.yellow_level,
    greenLevel: row.green_level,
    grayLevel: row.gray_level,
  };
}

export function assembleItemRecipes(
  craftedRows: readonly RecipeRow[],
  reagentRows: readonly RecipeRow[],
  reagentsBySpell: ReadonlyMap<number, readonly RecipeReagent[]>,
): ItemRecipes {
  const craftedBy: Recipe[] = craftedRows
    .slice(0, ITEM_CRAFTED_BY_MAX)
    .map((row) => ({ ...toRecipeRef(row), reagents: [...(reagentsBySpell.get(row.id) ?? [])] }));
  const reagentFor = reagentRows.slice(0, ITEM_REAGENT_FOR_MAX).map(toRecipeRef);
  return { craftedBy, reagentFor };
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

export async function listSpells(query: SpellListQuery): Promise<PaginatedResult<SpellSummary>> {
  if (
    query.minLevel !== undefined &&
    query.maxLevel !== undefined &&
    query.minLevel > query.maxLevel
  ) {
    throw AppError.badRequest('minLevel 不能大于 maxLevel');
  }
  return spellRepo.listSpells(query);
}

export async function getSpellDetail(id: number): Promise<SpellDetail> {
  const detail = await getOrSetCached(`spell:${id}`, async () => {
    const parts = await spellRepo.findSpellDetailParts(id);
    return parts ? assembleSpellDetail(parts) : null;
  });
  if (!detail) {
    throw AppError.notFound(`法术 ${id} 不存在`);
  }
  const previews = await getEntityPreviews('spell', id);
  return { ...detail, previews };
}

const EMPTY_SPELL_RELATED: SpellRelated = {
  triggeredByItems: [],
  taughtByItems: [],
  taughtBySpells: [],
  teaches: [],
  triggers: [],
  triggeredBy: [],
  castByNpcs: [],
  taughtByTrainers: [],
  talent: null,
};

export async function getSpellRelated(id: number): Promise<SpellRelated> {
  await getSpellDetail(id);
  const related = await getOrSetCached(`spell:${id}:related`, async () =>
    assembleSpellRelated(await spellRepo.findSpellRelatedParts(id)),
  );
  return related ?? EMPTY_SPELL_RELATED;
}

export async function listMounts(query: MountListQuery): Promise<PaginatedResult<MountSummary>> {
  return spellRepo.listMounts(query);
}

/** MCP get_mount 定位：按 spellId 或缰绳 itemId 取单条坐骑摘要 */
export async function getMountByCriteria(lookup: MountLookup): Promise<MountSummary> {
  const cacheKey =
    lookup.spellId !== undefined ? `mount:spell:${lookup.spellId}` : `mount:item:${lookup.itemId}`;
  const row = await getOrSetCached(cacheKey, () => spellRepo.findMountRow(lookup));
  if (!row) {
    throw AppError.notFound(
      `未找到对应坐骑（${
        lookup.spellId !== undefined ? `spellId=${lookup.spellId}` : `itemId=${lookup.itemId}`
      }）`,
    );
  }
  return spellRepo.toMountSummary(row);
}

export type RecipeSearchItem = RecipeSearchRow & { readonly reagents: RecipeReagent[] };

/** MCP list_recipes：配方检索并在服务层拼齐材料清单 */
export async function listRecipes(
  input: RecipeSearchInput,
  pagination: PaginationQuery,
): Promise<PaginatedResult<RecipeSearchItem>> {
  if (
    input.minSkill !== undefined &&
    input.maxSkill !== undefined &&
    input.minSkill > input.maxSkill
  ) {
    throw AppError.badRequest('minSkill 不能大于 maxSkill');
  }
  const result = await spellRepo.searchRecipes(input, pagination);
  const reagentsBySpell = await spellRepo.findReagentsOfRecipes(result.items.map((row) => row.id));
  return {
    ...result,
    items: result.items.map((row) => ({
      ...row,
      reagents: reagentsBySpell.get(row.id) ?? [],
    })),
  };
}

/** MCP get_npc 展开项：NPC 可施放法术（npc_cast 关系） */
export async function getNpcCastSpells(id: number): Promise<SpellRef[]> {
  await getNpcDetail(id);
  const spells = await getOrSetCached(`npc:${id}:cast-spells`, () =>
    spellRepo.findNpcCastSpells(id),
  );
  return spells ?? [];
}

const EMPTY_NPC_TRAINS: NpcTrains = {
  trainerType: null,
  requirement: 0,
  greetingZh: '',
  spells: [],
};

export async function getNpcTrains(id: number): Promise<NpcTrains> {
  await getNpcDetail(id);
  const trains = await getOrSetCached(`npc:${id}:trains`, async () =>
    assembleNpcTrains(await spellRepo.findNpcTrainsRows(id)),
  );
  return trains ?? EMPTY_NPC_TRAINS;
}

export async function getItemRecipes(id: number): Promise<ItemRecipes> {
  await getItemDetail(id);
  const recipes = await getOrSetCached(`item:${id}:recipes`, async () => {
    const [craftedRows, reagentRows] = await Promise.all([
      spellRepo.findRecipesByProduct(id),
      spellRepo.findRecipesByReagent(id),
    ]);
    const reagentsBySpell = await spellRepo.findReagentsOfRecipes(
      craftedRows.slice(0, ITEM_CRAFTED_BY_MAX).map((row) => row.id),
    );
    return assembleItemRecipes(craftedRows, reagentRows, reagentsBySpell);
  });
  return recipes ?? { craftedBy: [], reagentFor: [] };
}

export async function getItemSpells(id: number): Promise<ItemSpells> {
  await getItemDetail(id);
  const spells = await getOrSetCached(`item:${id}:spells`, async () =>
    assembleItemSpells(await spellRepo.findItemSpellRelations(id)),
  );
  return spells ?? { casts: [], teaches: [] };
}
