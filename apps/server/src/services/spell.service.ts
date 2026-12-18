import type {
  ItemRecipes,
  ItemSpells,
  MountListQuery,
  MountSummary,
  NpcTrains,
  PaginatedResult,
  PaginationQuery,
  RecipeReagent,
  SpellDetail,
  SpellListQuery,
  SpellRef,
  SpellRelated,
  SpellSummary,
} from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';
import * as mountRepo from '../repositories/mount.repo.js';
import * as recipeRepo from '../repositories/recipe.repo.js';
import {
  assembleSpellDetail,
  findSpellDetailParts,
  listSpells as listSpellsRepo,
} from '../repositories/spell.repo.js';
import {
  assembleItemSpells,
  assembleNpcTrains,
  assembleSpellRelated,
  findItemSpellRelations,
  findNpcCastSpells,
  findNpcTrainsRows,
  findSpellRelatedParts,
} from '../repositories/spell-relation.repo.js';
import { getOrSetCached } from './cache.service.js';
import { getItemDetail } from './item.service.js';
import { getNpcDetail } from './npc.service.js';
import { getEntityPreviews } from './preview.service.js';

export async function listSpells(query: SpellListQuery): Promise<PaginatedResult<SpellSummary>> {
  if (
    query.minLevel !== undefined &&
    query.maxLevel !== undefined &&
    query.minLevel > query.maxLevel
  ) {
    throw AppError.badRequest('minLevel 不能大于 maxLevel');
  }
  return listSpellsRepo(query);
}

export async function getSpellDetail(id: number): Promise<SpellDetail> {
  const detail = await getOrSetCached(`spell:${id}`, async () => {
    const parts = await findSpellDetailParts(id);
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
    assembleSpellRelated(await findSpellRelatedParts(id)),
  );
  return related ?? EMPTY_SPELL_RELATED;
}

export async function listMounts(query: MountListQuery): Promise<PaginatedResult<MountSummary>> {
  return mountRepo.listMounts(query);
}

/** MCP get_mount 定位：按 spellId 或缰绳 itemId 取单条坐骑摘要 */
export async function getMountByCriteria(lookup: mountRepo.MountLookup): Promise<MountSummary> {
  const cacheKey =
    lookup.spellId !== undefined ? `mount:spell:${lookup.spellId}` : `mount:item:${lookup.itemId}`;
  const row = await getOrSetCached(cacheKey, () => mountRepo.findMountRow(lookup));
  if (!row) {
    throw AppError.notFound(
      `未找到对应坐骑（${
        lookup.spellId !== undefined ? `spellId=${lookup.spellId}` : `itemId=${lookup.itemId}`
      }）`,
    );
  }
  return mountRepo.toMountSummary(row);
}

export type RecipeSearchItem = recipeRepo.RecipeSearchRow & { readonly reagents: RecipeReagent[] };

/** MCP list_recipes：配方检索并在服务层拼齐材料清单 */
export async function listRecipes(
  input: recipeRepo.RecipeSearchInput,
  pagination: PaginationQuery,
): Promise<PaginatedResult<RecipeSearchItem>> {
  if (
    input.minSkill !== undefined &&
    input.maxSkill !== undefined &&
    input.minSkill > input.maxSkill
  ) {
    throw AppError.badRequest('minSkill 不能大于 maxSkill');
  }
  const result = await recipeRepo.searchRecipes(input, pagination);
  const reagentsBySpell = await recipeRepo.findReagentsOfRecipes(result.items.map((row) => row.id));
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
  const spells = await getOrSetCached(`npc:${id}:cast-spells`, () => findNpcCastSpells(id));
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
    assembleNpcTrains(await findNpcTrainsRows(id)),
  );
  return trains ?? EMPTY_NPC_TRAINS;
}

export async function getItemRecipes(id: number): Promise<ItemRecipes> {
  await getItemDetail(id);
  const recipes = await getOrSetCached(`item:${id}:recipes`, async () => {
    const [craftedRows, reagentRows] = await Promise.all([
      recipeRepo.findRecipesByProduct(id),
      recipeRepo.findRecipesByReagent(id),
    ]);
    const reagentsBySpell = await recipeRepo.findReagentsOfRecipes(
      craftedRows.slice(0, recipeRepo.ITEM_CRAFTED_BY_MAX).map((row) => row.id),
    );
    return recipeRepo.assembleItemRecipes(craftedRows, reagentRows, reagentsBySpell);
  });
  return recipes ?? { craftedBy: [], reagentFor: [] };
}

export async function getItemSpells(id: number): Promise<ItemSpells> {
  await getItemDetail(id);
  const spells = await getOrSetCached(`item:${id}:spells`, async () =>
    assembleItemSpells(await findItemSpellRelations(id)),
  );
  return spells ?? { casts: [], teaches: [] };
}
