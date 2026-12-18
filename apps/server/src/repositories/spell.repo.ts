import type { JsonValue, SpellRelationType, SpellsTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  MOUNT_SOURCE_TYPE_MASKS,
  RACE_MASK_ALLIANCE,
  RACE_MASK_HORDE,
  getItemSide,
  spellDetailJsonSchema,
  type MountListQuery,
  type MountSort,
  type MountSummary,
  type PaginatedResult,
  type PaginationQuery,
  type RecipeReagent,
  type SpellDetailJson,
  type SpellListQuery,
  type SpellNpcRef,
  type SpellRef,
  type SpellSort,
  type SpellSummary,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { escapeLike, parseJsonColumn } from './item.repo.js';

export type SpellRow = Selectable<SpellsTable>;

const visibleSpell = sql<boolean>`(spell.cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`;
const visibleMount = sql<boolean>`(mount.cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`;

const SPELL_REF_COLUMNS = [
  'id',
  'name_zh',
  'name_en',
  'rank_zh',
  'icon',
  'category_type',
  'school_mask',
  'spell_level',
] as const;

export interface SpellRefRow {
  readonly id: number;
  readonly name_zh: string;
  readonly name_en: string;
  readonly rank_zh: string;
  readonly icon: string;
  readonly category_type: number;
  readonly school_mask: number;
  readonly spell_level: number;
}

/** 物品引用基座：法术效果 / 施法材料 / 关联物品共用，槽位触发类型由关系行补齐 */
export interface SpellItemRefBase {
  readonly id: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly icon: string;
  readonly quality: number;
}

function parseJsonValue(raw: JsonValue | null): unknown {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return raw ?? null;
}

export function parsePositiveIdList(raw: JsonValue | null): number[] {
  const parsed = parseJsonValue(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (value): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0,
  );
}

function uniquePositive(values: readonly (number | null | undefined)[]): number[] {
  return [
    ...new Set(values.filter((value): value is number => typeof value === 'number' && value > 0)),
  ];
}

export function toSpellRef(row: SpellRefRow): SpellRef {
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    rankZh: row.rank_zh,
    icon: row.icon,
    categoryType: row.category_type,
    schoolMask: row.school_mask,
    spellLevel: row.spell_level,
  };
}

export function toSpellSummary(row: SpellRow, trainingCost: number | null): SpellSummary {
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    rankZh: row.rank_zh,
    icon: row.icon,
    categoryType: row.category_type,
    schoolMask: row.school_mask,
    mechanic: row.mechanic,
    dispelType: row.dispel_type,
    spellLevel: row.spell_level,
    classMask: row.class_mask,
    skillLineId: row.skill_line_id,
    castTimeMs: row.cast_time_ms,
    cooldownMs: row.cooldown_ms,
    durationMs: row.duration_ms,
    isMount: row.is_mount,
    trainingCost,
    cuFlags: row.cu_flags,
  };
}

export function parseSpellDetail(row: SpellRow): SpellDetailJson {
  return spellDetailJsonSchema.parse(parseJsonColumn(row.detail_json));
}

type SpellSortColumn = 'spell.id' | 'spell.spell_level' | 'spell.name_zh';

const SPELL_SORT_COLUMNS: Record<
  SpellSort,
  { column: SpellSortColumn; direction: 'asc' | 'desc' }
> = {
  id: { column: 'spell.id', direction: 'asc' },
  '-id': { column: 'spell.id', direction: 'desc' },
  level: { column: 'spell.spell_level', direction: 'asc' },
  '-level': { column: 'spell.spell_level', direction: 'desc' },
  name: { column: 'spell.name_zh', direction: 'asc' },
  '-name': { column: 'spell.name_zh', direction: 'desc' },
};

/** 各训练师对该法术的最低收费（铜）；列表与详情共用，非训练师法术返回空 Map */
export async function findMinTrainingCosts(ids: readonly number[]): Promise<Map<number, number>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_trainers')
    .select(['spell_id', sql<number>`MIN(spell_cost)`.as('min_cost')])
    .where('spell_id', 'in', [...ids])
    .groupBy('spell_id')
    .execute();
  return new Map(rows.map((row) => [row.spell_id, Number(row.min_cost)]));
}

export async function listSpells(query: SpellListQuery): Promise<PaginatedResult<SpellSummary>> {
  const db = getDb();
  let base = db.selectFrom('wowdb_spells as spell').where(visibleSpell);

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('spell.name_zh', 'ilike', likePattern),
        eb('spell.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('spell.id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  // 学派与职业均为位掩码：任一位命中即匹配（多重学派法术可被任一学派筛出）
  if (query.school !== undefined) {
    base = base.where(sql<boolean>`(spell.school_mask & ${query.school}) <> 0`);
  }
  const classMask =
    query.class !== undefined ? query.class.reduce((mask, value) => mask | value, 0) : undefined;
  if (query.glyphType !== undefined) {
    // 雕文法术自身 class_mask=0 / skill_line_id=0，职业需按雕文行上的 class_mask 过滤
    const glyphType = query.glyphType - 1;
    base = base.where((eb) => {
      const glyphQuery = eb
        .selectFrom('wowdb_glyphs as g')
        .select(sql<number>`1`.as('hit'))
        .whereRef('g.spell_id', '=', 'spell.id')
        .where('g.glyph_type', '=', glyphType);
      const filtered =
        classMask !== undefined
          ? glyphQuery.where(sql<boolean>`(g.class_mask & ${classMask}) <> 0`)
          : glyphQuery;
      return eb.exists(filtered);
    });
  } else if (classMask !== undefined) {
    base = base.where(sql<boolean>`(spell.class_mask & ${classMask}) <> 0`);
  }
  if (query.category !== undefined) base = base.where('spell.category_type', '=', query.category);
  if (query.mechanic !== undefined) base = base.where('spell.mechanic', '=', query.mechanic);
  if (query.dispel !== undefined) base = base.where('spell.dispel_type', '=', query.dispel);
  if (query.minLevel !== undefined) base = base.where('spell.spell_level', '>=', query.minLevel);
  if (query.maxLevel !== undefined) base = base.where('spell.spell_level', '<=', query.maxLevel);
  if (query.skillLineId !== undefined) {
    base = base.where('spell.skill_line_id', 'in', query.skillLineId);
  }

  const sortSpec = SPELL_SORT_COLUMNS[query.sort];
  const offset = (query.page - 1) * query.pageSize;

  const dataQuery = base.selectAll('spell').orderBy(sortSpec.column, sortSpec.direction);
  const orderedQuery =
    sortSpec.column === 'spell.id' ? dataQuery : dataQuery.orderBy('spell.id', 'asc');

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    orderedQuery.limit(query.pageSize).offset(offset).execute(),
  ]);

  const costs = await findMinTrainingCosts(rows.map((row) => row.id));
  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map((row) => toSpellSummary(row, costs.get(row.id) ?? null)),
  };
}

export async function findSpellRefs(ids: readonly number[]): Promise<Map<number, SpellRef>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_spells')
    .select([...SPELL_REF_COLUMNS])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(rows.map((row) => [row.id, toSpellRef(row)]));
}

export async function findItemRefBases(
  ids: readonly number[],
): Promise<Map<number, SpellItemRefBase>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_items')
    .select(['id', 'name_zh', 'name_en', 'icon', 'quality'])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        nameZh: row.name_zh,
        nameEn: row.name_en,
        icon: row.icon,
        quality: row.quality,
      },
    ]),
  );
}

export async function findNpcRefs(ids: readonly number[]): Promise<Map<number, SpellNpcRef>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_creatures')
    .select(['id', 'name_zh', 'name_en', 'sub_name_zh', 'min_level', 'max_level', 'rank_type'])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(
    rows.map((row) => [
      row.id,
      {
        id: row.id,
        nameZh: row.name_zh,
        nameEn: row.name_en,
        subNameZh: row.sub_name_zh,
        minLevel: row.min_level,
        maxLevel: row.max_level,
        rankType: row.rank_type,
      },
    ]),
  );
}

export interface SpellDetailParts {
  readonly row: SpellRow;
  readonly trainingCost: number | null;
  readonly itemRefs: ReadonlyMap<number, SpellItemRefBase>;
  readonly npcRefs: ReadonlyMap<number, SpellNpcRef>;
  readonly spellRefs: ReadonlyMap<number, SpellRef>;
}

export async function findSpellDetailParts(id: number): Promise<SpellDetailParts | null> {
  const row = await getDb()
    .selectFrom('wowdb_spells as spell')
    .selectAll('spell')
    .where('spell.id', '=', id)
    .executeTakeFirst();
  if (!row) return null;

  const detail = parseSpellDetail(row);
  const itemIds = uniquePositive([
    ...detail.effects.map((effect) => effect.itemId),
    ...detail.reagents.map((reagent) => reagent.itemId),
  ]);
  const npcIds = uniquePositive(detail.effects.map((effect) => effect.creatureId));
  const spellIds = uniquePositive(detail.effects.map((effect) => effect.triggerSpellId));

  const [costs, itemRefs, npcRefs, spellRefs] = await Promise.all([
    findMinTrainingCosts([row.id]),
    findItemRefBases(itemIds),
    findNpcRefs(npcIds),
    findSpellRefs(spellIds),
  ]);

  return { row, trainingCost: costs.get(row.id) ?? null, itemRefs, npcRefs, spellRefs };
}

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

export async function searchRecipes(
  input: RecipeSearchInput,
  pagination: PaginationQuery,
): Promise<PaginatedResult<RecipeSearchRow>> {
  const db = getDb();
  let base = db
    .selectFrom('wowdb_recipes as recipe')
    .innerJoin('wowdb_spells as spell', 'spell.id', 'recipe.spell_id')
    .innerJoin('wowdb_items as product', 'product.id', 'recipe.product_item_id')
    .leftJoin('wowdb_skill_lines as skill', 'skill.id', 'recipe.skill_line_id');

  if (input.skillLine && input.skillLine.length > 0) {
    const likePattern = `%${escapeLike(input.skillLine)}%`;
    base = base.where((eb) =>
      eb.or([eb('skill.name_zh', 'ilike', likePattern), eb('skill.name_en', 'ilike', likePattern)]),
    );
  }
  if (input.productQ && input.productQ.length > 0) {
    const keyword = input.productQ;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('product.name_zh', 'ilike', likePattern),
        eb('product.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('product.id', '=', numericId));
      }
      return eb.or(conditions);
    });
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

  const offset = (pagination.page - 1) * pagination.pageSize;
  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    base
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
      .orderBy('recipe.spell_id', 'asc')
      .limit(pagination.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: pagination.page,
    pageSize: pagination.pageSize,
    items: rows,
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

export interface MountRow {
  readonly spell_id: number;
  readonly name_zh: string;
  readonly name_en: string;
  readonly icon: string;
  readonly mount_type: MountSummary['mountType'];
  readonly source_mask: number;
  readonly speed_ground: number;
  readonly speed_flying: number;
  readonly cu_flags: number;
  readonly item_id: number | null;
  readonly item_name_zh: string | null;
  readonly item_name_en: string | null;
  readonly item_quality: number | null;
  readonly item_race_mask: number | null;
  readonly creature_id: number | null;
  readonly creature_name_zh: string | null;
}

export function toMountSummary(row: MountRow): MountSummary {
  return {
    spellId: row.spell_id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    icon: row.icon,
    mountType: row.mount_type,
    speedGround: row.speed_ground,
    speedFlying: row.speed_flying,
    sourceMask: row.source_mask,
    // 无缰绳物品的坐骑（成就 / 任务奖励）无从判断阵营，按两者皆可展示
    side: row.item_race_mask === null ? 'both' : getItemSide(row.item_race_mask),
    itemId: row.item_id,
    itemNameZh: row.item_name_zh ?? '',
    itemNameEn: row.item_name_en ?? '',
    itemQuality: row.item_quality ?? -1,
    creatureId: row.creature_id,
    creatureNameZh: row.creature_name_zh ?? '',
    cuFlags: row.cu_flags,
  };
}

const MOUNT_COLUMNS = [
  'mount.spell_id',
  'mount.name_zh',
  'mount.name_en',
  'mount.icon',
  'mount.mount_type',
  'mount.source_mask',
  'mount.speed_ground',
  'mount.speed_flying',
  'mount.cu_flags',
  'item.id as item_id',
  'item.name_zh as item_name_zh',
  'item.name_en as item_name_en',
  'item.quality as item_quality',
  'item.allowable_race_mask as item_race_mask',
  'creature.id as creature_id',
  'creature.name_zh as creature_name_zh',
] as const;

/** 阵营筛选与 item.repo 的 sideCondition 同口径（按缰绳物品的种族掩码） */
function mountSideCondition(side: MountSummary['side']) {
  const allianceBits = sql<number>`(item.allowable_race_mask & ${RACE_MASK_ALLIANCE})`;
  const hordeBits = sql<number>`(item.allowable_race_mask & ${RACE_MASK_HORDE})`;
  switch (side) {
    case 'alliance':
      return sql<boolean>`${allianceBits} <> 0 AND ${hordeBits} = 0`;
    case 'horde':
      return sql<boolean>`${hordeBits} <> 0 AND ${allianceBits} = 0`;
    case 'both':
      return sql<boolean>`(mount.item_id IS NULL OR ((${allianceBits} = 0 AND ${hordeBits} = 0) OR (${allianceBits} <> 0 AND ${hordeBits} <> 0)))`;
  }
}

export async function listMounts(query: MountListQuery): Promise<PaginatedResult<MountSummary>> {
  const db = getDb();
  let base = db
    .selectFrom('wowdb_mounts as mount')
    .leftJoin('wowdb_items as item', 'item.id', 'mount.item_id')
    .leftJoin('wowdb_creatures as creature', 'creature.id', 'mount.creature_id')
    .where(visibleMount);

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('mount.name_zh', 'ilike', likePattern),
        eb('mount.name_en', 'ilike', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('mount.spell_id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.mountType !== undefined) base = base.where('mount.mount_type', '=', query.mountType);
  if (query.sourceType !== undefined) {
    const sourceMask = MOUNT_SOURCE_TYPE_MASKS[query.sourceType];
    base = base.where(sql<boolean>`(mount.source_mask & ${sourceMask}) <> 0`);
  }
  if (query.side !== undefined) base = base.where(mountSideCondition(query.side));

  const offset = (query.page - 1) * query.pageSize;
  const speed = sql<number>`GREATEST(mount.speed_ground, mount.speed_flying)`;
  const orderBy: Record<MountSort, () => typeof base> = {
    id: () => base.orderBy('mount.spell_id', 'asc'),
    '-id': () => base.orderBy('mount.spell_id', 'desc'),
    name: () => base.orderBy('mount.name_zh', 'asc').orderBy('mount.spell_id', 'asc'),
    '-name': () => base.orderBy('mount.name_zh', 'desc').orderBy('mount.spell_id', 'asc'),
    speed: () => base.orderBy(speed, 'asc').orderBy('mount.spell_id', 'asc'),
    '-speed': () => base.orderBy(speed, 'desc').orderBy('mount.spell_id', 'asc'),
  };

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    orderBy[query.sort]()
      .select([...MOUNT_COLUMNS])
      .limit(query.pageSize)
      .offset(offset)
      .execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toMountSummary),
  };
}

export interface MountLookup {
  readonly itemId?: number;
  readonly spellId?: number;
}

/** get_mount 定位：按 spellId 或缰绳 itemId 取坐骑行（直达详情不禁用隐藏行） */
export async function findMountRow(lookup: MountLookup): Promise<MountRow | null> {
  let qb = getDb()
    .selectFrom('wowdb_mounts as mount')
    .leftJoin('wowdb_items as item', 'item.id', 'mount.item_id')
    .leftJoin('wowdb_creatures as creature', 'creature.id', 'mount.creature_id')
    .select([...MOUNT_COLUMNS]);
  if (lookup.spellId !== undefined) {
    qb = qb.where('mount.spell_id', '=', lookup.spellId);
  } else if (lookup.itemId !== undefined) {
    qb = qb.where('mount.item_id', '=', lookup.itemId);
  }
  const row = await qb.orderBy('mount.spell_id', 'asc').executeTakeFirst();
  return row ?? null;
}
