import type {
  ItemRecipes,
  PaginatedResult,
  PaginationQuery,
  Recipe,
  RecipeReagent,
  RecipeRef,
} from '@acore-wowdb/shared';
import { sql } from 'kysely';

import { getDb } from '../db/kysely.js';
import { toSpellRef, type SpellRefRow } from './spell.repo.js';
import { keywordCondition, paginateQuery } from './sql-helpers.js';

export interface RecipeRow extends SpellRefRow {
  readonly skill_line_id: number;
  readonly skill_line_name_zh: string | null;
  readonly skill_line_name_en: string | null;
  readonly product_item_id: number;
  readonly product_count: number;
  readonly req_skill_value: number;
  readonly orange_level: number;
  readonly yellow_level: number;
  readonly green_level: number;
  readonly gray_level: number;
}

const RECIPE_COLUMNS = [
  'spell.id',
  'spell.name_zh',
  'spell.name_en',
  'spell.rank_zh',
  'spell.icon',
  'spell.category_type',
  'spell.school_mask',
  'spell.spell_level',
  'recipe.skill_line_id',
  'skill.name_zh as skill_line_name_zh',
  'skill.name_en as skill_line_name_en',
  'recipe.product_item_id',
  'recipe.product_count',
  'recipe.req_skill_value',
  'recipe.orange_level',
  'recipe.yellow_level',
  'recipe.green_level',
  'recipe.gray_level',
] as const;

function recipeQuery() {
  return getDb()
    .selectFrom('wowdb_recipes as recipe')
    .innerJoin('wowdb_spells as spell', 'spell.id', 'recipe.spell_id')
    .leftJoin('wowdb_skill_lines as skill', 'skill.id', 'recipe.skill_line_id');
}

/** 产出该物品的配方 */
export async function findRecipesByProduct(itemId: number): Promise<RecipeRow[]> {
  return recipeQuery()
    .select([...RECIPE_COLUMNS])
    .where('recipe.product_item_id', '=', itemId)
    .orderBy('recipe.req_skill_value', 'asc')
    .orderBy('recipe.spell_id', 'asc')
    .execute();
}

/** 把该物品作为材料的配方 */
export async function findRecipesByReagent(itemId: number): Promise<RecipeRow[]> {
  return recipeQuery()
    .select([...RECIPE_COLUMNS])
    .innerJoin('wowdb_recipe_reagents as reagent', 'reagent.recipe_spell_id', 'recipe.spell_id')
    .where('reagent.reagent_item_id', '=', itemId)
    .orderBy('recipe.req_skill_value', 'asc')
    .orderBy('recipe.spell_id', 'asc')
    .execute();
}

export async function findReagentsOfRecipes(
  spellIds: readonly number[],
): Promise<Map<number, RecipeReagent[]>> {
  if (spellIds.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_recipe_reagents as reagent')
    .innerJoin('wowdb_items as item', 'item.id', 'reagent.reagent_item_id')
    .select([
      'reagent.recipe_spell_id',
      'reagent.reagent_count',
      'item.id as item_id',
      'item.name_zh',
      'item.name_en',
      'item.icon',
      'item.quality',
    ])
    .where('reagent.recipe_spell_id', 'in', [...spellIds])
    .orderBy('reagent.reagent_item_id', 'asc')
    .execute();

  const result = new Map<number, RecipeReagent[]>();
  for (const row of rows) {
    const list = result.get(row.recipe_spell_id) ?? [];
    list.push({
      itemId: row.item_id,
      nameZh: row.name_zh,
      nameEn: row.name_en,
      icon: row.icon,
      quality: row.quality,
      count: row.reagent_count,
    });
    result.set(row.recipe_spell_id, list);
  }
  return result;
}

export interface RecipeSearchInput {
  /** 专业技能名关键字（匹配 skill_lines.name_zh / name_en） */
  readonly skillLine?: string;
  /** 产物关键字（匹配产物 name_zh / name_en 或精确 ID） */
  readonly productQ?: string;
  /** 作为材料反查某材料能做什么 */
  readonly reagentItemId?: number;
  readonly minSkill?: number;
  readonly maxSkill?: number;
  readonly minItemLevel?: number;
}

export interface RecipeSearchRow extends RecipeRow {
  readonly product_name_zh: string;
  readonly product_name_en: string;
  readonly product_icon: string;
  readonly product_quality: number;
  readonly product_item_level: number;
}

/** MCP list_recipes 行 DTO：配方法术 + 专业 + 产物摘要 + 材料清单 */
export interface RecipeSearchItem {
  readonly spellId: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly rankZh: string;
  readonly icon: string;
  readonly skillLineId: number;
  readonly skillLineNameZh: string;
  readonly skillLineNameEn: string;
  readonly productItemId: number;
  readonly productNameZh: string;
  readonly productNameEn: string;
  readonly productCount: number;
  readonly productQuality: number;
  readonly productItemLevel: number;
  readonly reqSkillValue: number;
  readonly orangeLevel: number;
  readonly yellowLevel: number;
  readonly greenLevel: number;
  readonly grayLevel: number;
  readonly reagents: RecipeReagent[];
}

export function toRecipeSearchItem(
  row: RecipeSearchRow,
  reagents: readonly RecipeReagent[],
): RecipeSearchItem {
  return {
    spellId: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    rankZh: row.rank_zh,
    icon: row.icon,
    skillLineId: row.skill_line_id,
    skillLineNameZh: row.skill_line_name_zh ?? '',
    skillLineNameEn: row.skill_line_name_en ?? '',
    productItemId: row.product_item_id,
    productNameZh: row.product_name_zh,
    productNameEn: row.product_name_en,
    productCount: row.product_count,
    productQuality: row.product_quality,
    productItemLevel: row.product_item_level,
    reqSkillValue: row.req_skill_value,
    orangeLevel: row.orange_level,
    yellowLevel: row.yellow_level,
    greenLevel: row.green_level,
    grayLevel: row.gray_level,
    reagents: [...reagents],
  };
}

/** MCP list_recipes：多条件筛选配方并分页，材料清单按当页法术一次补齐 */
export async function searchRecipes(
  input: RecipeSearchInput,
  pagination: PaginationQuery,
): Promise<PaginatedResult<RecipeSearchItem>> {
  const db = getDb();
  let base = db
    .selectFrom('wowdb_recipes as recipe')
    .innerJoin('wowdb_spells as spell', 'spell.id', 'recipe.spell_id')
    .innerJoin('wowdb_items as product', 'product.id', 'recipe.product_item_id')
    .leftJoin('wowdb_skill_lines as skill', 'skill.id', 'recipe.skill_line_id');

  if (input.skillLine && input.skillLine.length > 0) {
    const skillLine = input.skillLine;
    base = base.where((eb) => keywordCondition(eb, skillLine, ['skill.name_zh', 'skill.name_en']));
  }
  if (input.productQ && input.productQ.length > 0) {
    const keyword = input.productQ;
    base = base.where((eb) =>
      keywordCondition(eb, keyword, ['product.name_zh', 'product.name_en'], 'product.id'),
    );
  }
  if (input.reagentItemId !== undefined) {
    const reagentItemId = input.reagentItemId;
    base = base.where((eb) =>
      eb.exists(
        eb
          .selectFrom('wowdb_recipe_reagents as reagent')
          .select(sql<number>`1`.as('hit'))
          .whereRef('reagent.recipe_spell_id', '=', 'recipe.spell_id')
          .where('reagent.reagent_item_id', '=', reagentItemId),
      ),
    );
  }
  if (input.minSkill !== undefined)
    base = base.where('recipe.req_skill_value', '>=', input.minSkill);
  if (input.maxSkill !== undefined)
    base = base.where('recipe.req_skill_value', '<=', input.maxSkill);
  if (input.minItemLevel !== undefined) {
    base = base.where('product.item_level', '>=', input.minItemLevel);
  }

  const dataQuery = base
    .select([
      ...RECIPE_COLUMNS,
      'product.name_zh as product_name_zh',
      'product.name_en as product_name_en',
      'product.icon as product_icon',
      'product.quality as product_quality',
      'product.item_level as product_item_level',
    ])
    .orderBy('recipe.skill_line_id', 'asc')
    .orderBy('recipe.req_skill_value', 'asc')
    .orderBy('recipe.spell_id', 'asc');

  const result = await paginateQuery(dataQuery, pagination, (rows) => rows);
  const reagentsBySpell = await findReagentsOfRecipes(result.items.map((row) => row.id));
  return {
    ...result,
    items: result.items.map((row) => toRecipeSearchItem(row, reagentsBySpell.get(row.id) ?? [])),
  };
}

export const ITEM_CRAFTED_BY_MAX = 20;
const ITEM_REAGENT_FOR_MAX = 100;

export function toRecipeRef(row: RecipeRow): RecipeRef {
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
