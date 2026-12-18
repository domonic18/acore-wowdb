import type { SpellsTable } from '@acore-wowdb/db';
import {
  spellDetailJsonSchema,
  type PaginatedResult,
  type SpellDetail,
  type SpellDetailJson,
  type SpellListQuery,
  type SpellNpcRef,
  type SpellRef,
  type SpellSort,
  type SpellSummary,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import {
  keywordCondition,
  paginateQuery,
  parseJsonColumn,
  uniquePositive,
  visibleOnly,
} from './sql-helpers.js';

export type SpellRow = Selectable<SpellsTable>;

const visibleSpell = visibleOnly('spell');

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
    base = base.where((eb) =>
      keywordCondition(eb, keyword, ['spell.name_zh', 'spell.name_en'], 'spell.id'),
    );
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

  const dataQuery = base.selectAll('spell').orderBy(sortSpec.column, sortSpec.direction);
  const orderedQuery =
    sortSpec.column === 'spell.id' ? dataQuery : dataQuery.orderBy('spell.id', 'asc');

  return paginateQuery(orderedQuery, query, async (rows) => {
    const costs = await findMinTrainingCosts(rows.map((row) => row.id));
    return rows.map((row) => toSpellSummary(row, costs.get(row.id) ?? null));
  });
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

export function assembleSpellDetail(parts: SpellDetailParts): SpellDetail {
  const detail = parseSpellDetail(parts.row);
  const effects = detail.effects.map((effect) => {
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
