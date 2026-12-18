import type {
  GlyphsTable,
  MountsTable,
  RecipeReagentsTable,
  RecipesTable,
  SkillLinesTable,
  SpellRelationsTable,
  SpellsTable,
  TalentTabsTable,
  TalentsTable,
  TrainersTable,
} from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildSpellRecords } from '../builders/spell.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractLiveEntityIds, extractLiveItems } from '../extractors/live.extractor.js';
import {
  extractSpellDbcTables,
  extractSpellWorldData,
  type SpellExtractionResult,
} from '../extractors/spell.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { ITEM_SOURCE_COLUMNS, SEARCH_INDEX_COLUMNS } from '../loaders/columns.js';
import { runEntitySync, type EntitySyncResult } from '../loaders/run-entity-sync.js';
import { SPELL_CARRY_OVER_OWNERS, SPELL_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { buildSyncVersion, insertSyncRun, type TargetEnv } from '../loaders/sync-runs.js';
import type { WowDbClient } from '../loaders/target-db.js';

const SPELL_COLUMNS: readonly (keyof SpellsTable)[] = [
  'id',
  'name_zh',
  'name_en',
  'rank_zh',
  'description_raw_zh',
  'description_parsed_zh',
  'aura_parsed_zh',
  'icon',
  'category_type',
  'school_mask',
  'mechanic',
  'dispel_type',
  'spell_level',
  'class_mask',
  'skill_line_id',
  'cast_time_ms',
  'cooldown_ms',
  'duration_ms',
  'range_max',
  'is_mount',
  'cu_flags',
  'detail_json',
];

const MOUNT_COLUMNS: readonly (keyof MountsTable)[] = [
  'spell_id',
  'item_id',
  'creature_id',
  'name_zh',
  'name_en',
  'icon',
  'mount_type',
  'source_mask',
  'speed_ground',
  'speed_flying',
  'cu_flags',
  'detail_json',
];

const TRAINER_COLUMNS: readonly (keyof Omit<TrainersTable, 'id'>)[] = [
  'creature_id',
  'trainer_type',
  'requirement',
  'spell_id',
  'spell_cost',
  'req_skill_id',
  'req_skill_value',
  'req_level',
  'req_abilities_json',
  'greeting_zh',
];

const RECIPE_COLUMNS: readonly (keyof RecipesTable)[] = [
  'spell_id',
  'skill_line_id',
  'product_item_id',
  'product_count',
  'req_skill_value',
  'orange_level',
  'yellow_level',
  'green_level',
  'gray_level',
  'reagents_json',
];

const RECIPE_REAGENT_COLUMNS: readonly (keyof RecipeReagentsTable)[] = [
  'reagent_item_id',
  'recipe_spell_id',
  'reagent_count',
];

const GLYPH_COLUMNS: readonly (keyof GlyphsTable)[] = [
  'id',
  'spell_id',
  'item_id',
  'class_mask',
  'glyph_type',
  'name_zh',
  'description_parsed_zh',
  'icon',
];

const SKILL_LINE_COLUMNS: readonly (keyof SkillLinesTable)[] = [
  'id',
  'category_id',
  'category_name_zh',
  'category_name_en',
  'name_zh',
  'name_en',
  'description_zh',
  'icon',
];

const TALENT_COLUMNS: readonly (keyof TalentsTable)[] = [
  'id',
  'tab_id',
  'row_index',
  'col_index',
  'rank_spell_ids_json',
  'depends_on_talent_id',
  'depends_on_rank',
];

const TALENT_TAB_COLUMNS: readonly (keyof TalentTabsTable)[] = [
  'id',
  'class_mask',
  'tab_index',
  'name_zh',
  'name_en',
  'icon',
  'background_file',
];

const SPELL_RELATION_COLUMNS: readonly (keyof Omit<SpellRelationsTable, 'id'>)[] = [
  'spell_id',
  'relation_type',
  'ref_id',
  'extra_json',
];

export interface SpellsSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  /** 抽样条数（按 Spell ID 升序取前 N 条），仅本地验证；带 limit 时守卫不与 DBC 全量比对 */
  readonly limit?: number;
}

export type SpellsSyncResult = EntitySyncResult;

/**
 * 法术域端到端同步：15 个 DBC + 源库训练师 / 生物施法 / 物品法术槽 → 线上物品与生物集合过滤 → 构建 →
 * 影子表写入（12 张）→ 质量守卫 → 原子切表。
 * 坐骑来源沿用缰绳物品线上 source_mask，配方产物的 craft 来源由 items 管道最后叠加进 source_mask，
 * 因此全量同步把本管道排在 npcs 之后、items 之前。
 * 失败时删除影子表并标记 sync_run 为 failed，绝不切表。
 */
export async function runSpellsSync(
  worldDb: WorldDbClient,
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: SpellsSyncOptions,
  log: Logger,
): Promise<SpellsSyncResult> {
  const startedAt = Date.now();
  const limited = options.limit !== undefined;

  const [dbc, world] = await Promise.all([
    extractSpellDbcTables(dbcSource),
    extractSpellWorldData(worldDb),
  ]);
  // 源库锚点取各相关表的抽取行数：任一表增删行都会改变 sync_version
  const sourceAnchor = [
    `trainer=${world.trainers.length}`,
    `trainer_spell=${world.trainerSpells.length}`,
    `default_trainer=${world.defaultTrainers.length}`,
    `creature_spell=${world.creatureSpells.length}`,
    `item_spell=${world.itemSpells.length}`,
  ].join(',');
  const extraction: SpellExtractionResult = {
    tables: limited
      ? {
          ...dbc.tables,
          spells: [...dbc.tables.spells].sort((a, b) => a.id - b.id).slice(0, options.limit),
        }
      : dbc.tables,
    dbcFingerprint: dbc.dbcFingerprint,
    sourceAnchor,
    totalSourceCount: dbc.totalSourceCount,
  };
  log.info(
    {
      spells: extraction.tables.spells.length,
      totalSpells: extraction.totalSourceCount,
      trainers: world.trainers.length,
      trainerSpells: world.trainerSpells.length,
      itemSpells: world.itemSpells.length,
    },
    '法术抽取完成',
  );

  const syncVersion = buildSyncVersion(extraction.sourceAnchor, extraction.dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: extraction.sourceAnchor,
    dbcFingerprint: extraction.dbcFingerprint,
  });

  return runEntitySync({
    wowDb,
    log,
    scopeTables: SPELL_SCOPE_TABLES,
    owners: SPELL_CARRY_OVER_OWNERS,
    syncVersion,
    runId,
    startedAt,
    redisUrl: options.redisUrl,
    redisKeyPrefix: options.redisKeyPrefix,
    successMessage: '法术同步成功',
    failedExtra: { limited },
    write: async () => {
      const [liveItems, liveCreatureIds] = await Promise.all([
        extractLiveItems(wowDb),
        extractLiveEntityIds(wowDb, 'wowdb_creatures'),
      ]);
      const built = buildSpellRecords(extraction, world, { liveItems, liveCreatureIds });
      log.info(
        {
          spells: built.records.length,
          mounts: built.mounts.length,
          trainers: built.trainers.length,
          recipes: built.recipes.length,
          glyphs: built.glyphs.length,
          relations: built.relations.length,
          itemSources: built.itemSourceRows.length,
          skipped: built.skipped,
        },
        '法术构建完成',
      );

      const insertedSpells = await wowDb.insertMany(
        shadowName('wowdb_spells'),
        SPELL_COLUMNS,
        built.records,
      );
      const insertedMounts = await wowDb.insertMany(
        shadowName('wowdb_mounts'),
        MOUNT_COLUMNS,
        built.mounts,
      );
      const insertedTrainers = await wowDb.insertMany(
        shadowName('wowdb_trainers'),
        TRAINER_COLUMNS,
        built.trainers,
      );
      const insertedRecipes = await wowDb.insertMany(
        shadowName('wowdb_recipes'),
        RECIPE_COLUMNS,
        built.recipes,
      );
      const insertedReagents = await wowDb.insertMany(
        shadowName('wowdb_recipe_reagents'),
        RECIPE_REAGENT_COLUMNS,
        built.recipeReagents,
      );
      const insertedGlyphs = await wowDb.insertMany(
        shadowName('wowdb_glyphs'),
        GLYPH_COLUMNS,
        built.glyphs,
      );
      const insertedSkillLines = await wowDb.insertMany(
        shadowName('wowdb_skill_lines'),
        SKILL_LINE_COLUMNS,
        built.skillLines,
      );
      const insertedTalents = await wowDb.insertMany(
        shadowName('wowdb_talents'),
        TALENT_COLUMNS,
        built.talents,
      );
      const insertedTalentTabs = await wowDb.insertMany(
        shadowName('wowdb_talent_tabs'),
        TALENT_TAB_COLUMNS,
        built.talentTabs,
      );
      const insertedRelations = await wowDb.insertMany(
        shadowName('wowdb_spell_relations'),
        SPELL_RELATION_COLUMNS,
        built.relations,
      );
      const insertedSources = await wowDb.insertMany(
        shadowName('wowdb_item_sources'),
        ITEM_SOURCE_COLUMNS,
        built.itemSourceRows,
      );
      const insertedSearch = await wowDb.insertMany(
        shadowName('wowdb_search_index'),
        SEARCH_INDEX_COLUMNS,
        built.searchIndex,
      );

      return {
        gate: {
          expectedItems: null,
          expectedCreatures: null,
          expectedSpells: limited ? null : extraction.totalSourceCount,
          limited,
        },
        stats: { skipped: built.skipped, limited },
        writeLog: {
          spells: insertedSpells,
          mounts: insertedMounts,
          trainers: insertedTrainers,
          recipes: insertedRecipes,
          recipeReagents: insertedReagents,
          glyphs: insertedGlyphs,
          skillLines: insertedSkillLines,
          talents: insertedTalents,
          talentTabs: insertedTalentTabs,
          relations: insertedRelations,
          itemSources: insertedSources,
          searchIndex: insertedSearch,
        },
      };
    },
  });
}
