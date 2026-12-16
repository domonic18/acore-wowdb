import type {
  AchievementCategoriesTable,
  AchievementCriteriaTable,
  AchievementsTable,
  CurrenciesTable,
  EventsTable,
  FactionsTable,
  ItemSetsTable,
  SearchIndexTable,
  TitlesTable,
} from '@acore-wowdb/db';
import type { Logger } from 'pino';

import { buildDictRecords } from '../builders/dict.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import {
  extractDictDbcTables,
  extractGameEvents,
  type DictExtractionResult,
} from '../extractors/dict.extractor.js';
import {
  extractLiveItemDetails,
  extractLiveSkillLines,
  extractLiveSpellRefs,
} from '../extractors/live.extractor.js';
import type { WorldDbClient } from '../extractors/world-db.js';
import { carryOverCounts, insertCarryOver, readCarryOver } from '../loaders/carry-over.js';
import { runQualityGate, type QualityGateResult } from '../loaders/quality-gate.js';
import { DICT_CARRY_OVER_OWNERS, DICT_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { dropShadowTables, recreateShadowTables } from '../loaders/shadow-tables.js';
import {
  buildSyncVersion,
  finishSyncRun,
  insertSyncRun,
  type TargetEnv,
} from '../loaders/sync-runs.js';
import { switchShadowTables } from '../loaders/switch.js';
import type { WowDbClient } from '../loaders/target-db.js';
import { publishSyncVersion } from '../loaders/version-key.js';
import { QualityGateError } from './items.pipeline.js';

const ITEM_SET_COLUMNS: readonly (keyof ItemSetsTable)[] = [
  'id',
  'name_zh',
  'name_en',
  'class_mask',
  'set_type',
  'min_item_level',
  'max_item_level',
  'piece_count',
  'items_json',
  'bonuses_json',
];

const ACHIEVEMENT_COLUMNS: readonly (keyof AchievementsTable)[] = [
  'id',
  'name_zh',
  'name_en',
  'description_zh',
  'category_id',
  'parent_category_id',
  'points',
  'side',
  'icon',
  'reward_zh',
  'prev_achievement_id',
  'achievement_flags',
  'cu_flags',
  'detail_json',
];

const ACHIEVEMENT_CATEGORY_COLUMNS: readonly (keyof AchievementCategoriesTable)[] = [
  'id',
  'parent_id',
  'name_zh',
  'name_en',
  'ui_order',
];

const ACHIEVEMENT_CRITERIA_COLUMNS: readonly (keyof AchievementCriteriaTable)[] = [
  'id',
  'achievement_id',
  'criteria_type',
  'asset_id',
  'quantity',
  'description_zh',
  'order_index',
];

const FACTION_COLUMNS: readonly (keyof FactionsTable)[] = [
  'id',
  'parent_faction_id',
  'name_zh',
  'name_en',
  'description_zh',
  'side',
  'category_id',
  'detail_json',
];

const TITLE_COLUMNS: readonly (keyof TitlesTable)[] = [
  'id',
  'name_male_zh',
  'name_female_zh',
  'name_en',
  'side',
  'source_json',
];

const CURRENCY_COLUMNS: readonly (keyof CurrenciesTable)[] = [
  'id',
  'item_id',
  'category_id',
  'category_name_zh',
  'category_name_en',
  'name_zh',
  'name_en',
  'icon',
  'description_zh',
];

const EVENT_COLUMNS: readonly (keyof EventsTable)[] = [
  'id',
  'holiday_id',
  'name_zh',
  'name_en',
  'description_zh',
  'icon',
  'detail_json',
];

const SEARCH_INDEX_COLUMNS: readonly (keyof SearchIndexTable)[] = [
  'entity_type',
  'entity_id',
  'name_zh',
  'name_en',
  'sub_text_zh',
  'icon',
  'quality',
  'item_level',
  'req_level',
  'cu_flags',
  'popularity',
];

export interface DictSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  /** 抽样条数（各表按 ID 升序取前 N 条），仅本地验证；带 limit 时守卫不与 DBC / 源库全量比对 */
  readonly limit?: number;
}

export interface DictSyncResult {
  readonly runId: number;
  readonly syncVersion: string;
  readonly gate: QualityGateResult;
  readonly durationMs: number;
  readonly redisPublished: boolean;
  readonly stats: Readonly<Record<string, unknown>>;
}

function byId<T extends { readonly id: number }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => a.id - b.id);
}

/**
 * 字典域端到端同步：12 个 DBC + 源库 game_event + 线上物品 / 法术 / 专业 → 构建 →
 * 影子表写入（8 张字典表 + search_index）→ 质量守卫 → 原子切表。
 * 套装部件 / 加成法术 / 货币物品只物化线上已有实体，skill 检索行按线上 wowdb_skill_lines 逐行生成，
 * 因此全量同步排在 spells / items 之后。
 * 失败时删除影子表并标记 sync_run 为 failed，绝不切表。
 */
export async function runDictSync(
  worldDb: WorldDbClient,
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: DictSyncOptions,
  log: Logger,
): Promise<DictSyncResult> {
  const startedAt = Date.now();
  const limited = options.limit !== undefined;
  const limit = options.limit ?? 0;

  const [dbc, events] = await Promise.all([
    extractDictDbcTables(dbcSource),
    extractGameEvents(worldDb),
  ]);
  // 源库锚点取 game_event 抽取行数：任一行增删都会改变 sync_version（DBC 变更由指纹覆盖）
  const sourceAnchor = `game_event=${events.length}`;
  let tables = dbc.tables;
  if (limited) {
    const achievements = byId(dbc.tables.achievements).slice(0, limit);
    const achievementIds = new Set(achievements.map((row) => row.id));
    tables = {
      ...dbc.tables,
      itemSets: byId(dbc.tables.itemSets).slice(0, limit),
      achievements,
      achievementCriteria: dbc.tables.achievementCriteria.filter((row) =>
        achievementIds.has(row.achievementId),
      ),
      factions: byId(dbc.tables.factions).slice(0, limit),
      titles: byId(dbc.tables.titles).slice(0, limit),
      currencyTypes: byId(dbc.tables.currencyTypes).slice(0, limit),
    };
  }
  const extraction: DictExtractionResult = {
    tables,
    dbcFingerprint: dbc.dbcFingerprint,
    sourceAnchor,
    sourceCounts: {
      ...dbc.sourceCounts,
      events: events.length,
    },
  };
  const limitedEvents = limited ? events.slice(0, limit) : events;
  log.info(
    {
      itemSets: extraction.tables.itemSets.length,
      achievements: extraction.tables.achievements.length,
      factions: extraction.tables.factions.length,
      titles: extraction.tables.titles.length,
      currencies: extraction.tables.currencyTypes.length,
      events: limitedEvents.length,
    },
    '字典抽取完成',
  );

  const syncVersion = buildSyncVersion(extraction.sourceAnchor, extraction.dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: extraction.sourceAnchor,
    dbcFingerprint: extraction.dbcFingerprint,
  });

  try {
    const itemIds = new Set<number>();
    const spellIds = new Set<number>();
    for (const row of extraction.tables.itemSets) {
      for (const itemId of row.itemIds) itemIds.add(itemId);
      for (const bonus of row.bonuses) spellIds.add(bonus.spellId);
    }
    for (const row of extraction.tables.currencyTypes) itemIds.add(row.itemId);

    const [liveItems, liveSpells, liveSkillLines] = await Promise.all([
      extractLiveItemDetails(wowDb, itemIds),
      extractLiveSpellRefs(wowDb, spellIds),
      extractLiveSkillLines(wowDb),
    ]);
    const built = buildDictRecords(extraction.tables, limitedEvents, {
      liveItems,
      liveSpells,
      liveSkillLines,
    });
    log.info(
      {
        itemSets: built.itemSets.length,
        achievements: built.achievements.length,
        achievementCategories: built.achievementCategories.length,
        achievementCriteria: built.achievementCriteria.length,
        factions: built.factions.length,
        titles: built.titles.length,
        currencies: built.currencies.length,
        events: built.events.length,
        searchIndex: built.searchIndex.length,
        skipped: built.skipped,
      },
      '字典构建完成',
    );

    // 共享检索表整表重建：其余 entity_type 的行必须 carry-over
    const carryOver = await readCarryOver(wowDb, DICT_CARRY_OVER_OWNERS);

    await recreateShadowTables(wowDb, DICT_SCOPE_TABLES);
    const insertedItemSets = await wowDb.insertMany(
      shadowName('wowdb_item_sets'),
      ITEM_SET_COLUMNS,
      built.itemSets,
    );
    const insertedAchievements = await wowDb.insertMany(
      shadowName('wowdb_achievements'),
      ACHIEVEMENT_COLUMNS,
      built.achievements,
    );
    const insertedCategories = await wowDb.insertMany(
      shadowName('wowdb_achievement_categories'),
      ACHIEVEMENT_CATEGORY_COLUMNS,
      built.achievementCategories,
    );
    const insertedCriteria = await wowDb.insertMany(
      shadowName('wowdb_achievement_criteria'),
      ACHIEVEMENT_CRITERIA_COLUMNS,
      built.achievementCriteria,
    );
    const insertedFactions = await wowDb.insertMany(
      shadowName('wowdb_factions'),
      FACTION_COLUMNS,
      built.factions,
    );
    const insertedTitles = await wowDb.insertMany(
      shadowName('wowdb_titles'),
      TITLE_COLUMNS,
      built.titles,
    );
    const insertedCurrencies = await wowDb.insertMany(
      shadowName('wowdb_currencies'),
      CURRENCY_COLUMNS,
      built.currencies,
    );
    const insertedEvents = await wowDb.insertMany(
      shadowName('wowdb_events'),
      EVENT_COLUMNS,
      built.events,
    );
    const insertedSearch = await wowDb.insertMany(
      shadowName('wowdb_search_index'),
      SEARCH_INDEX_COLUMNS,
      built.searchIndex,
    );
    await insertCarryOver(wowDb, carryOver);
    const carryOverRows = Object.values(carryOver).reduce(
      (sum, result) => sum + result.rows.length,
      0,
    );
    log.info(
      {
        itemSets: insertedItemSets,
        achievements: insertedAchievements,
        achievementCategories: insertedCategories,
        achievementCriteria: insertedCriteria,
        factions: insertedFactions,
        titles: insertedTitles,
        currencies: insertedCurrencies,
        events: insertedEvents,
        searchIndex: insertedSearch,
        carryOver: carryOverRows,
      },
      '影子表写入完成',
    );

    const gate = await runQualityGate(wowDb, {
      expectedItems: null,
      expectedCreatures: null,
      limited,
      tables: DICT_SCOPE_TABLES,
      carryOverCounts: carryOverCounts(carryOver),
      // 空套装 / 部件全缺套装 / 货币物品不在线上是预期跳过，基数按跳过数扣减后再比 98%
      expectedItemSets: limited
        ? null
        : extraction.sourceCounts.itemSets -
          built.skipped.emptyItemSets -
          built.skipped.missingItemSets,
      expectedAchievements: limited ? null : extraction.sourceCounts.achievements,
      expectedFactions: limited ? null : extraction.sourceCounts.factions,
      expectedTitles: limited ? null : extraction.sourceCounts.titles,
      expectedCurrencies: limited
        ? null
        : extraction.sourceCounts.currencies - built.skipped.missingCurrencyItems,
      expectedEvents: limited ? null : extraction.sourceCounts.events,
    });
    for (const warning of gate.warnings) log.warn(warning);
    if (!gate.passed) throw new QualityGateError(gate.errors);

    await switchShadowTables(wowDb, DICT_SCOPE_TABLES);
    log.info({ tables: DICT_SCOPE_TABLES }, '原子切表完成');

    const redisPublished = await publishSyncVersion(
      options.redisUrl,
      options.redisKeyPrefix,
      syncVersion,
    );

    const durationMs = Date.now() - startedAt;
    const stats = {
      ...gate.metrics,
      // 专业表由法术管道拥有、字典管道只写检索行；站点元信息的 skills 计数需要该键
      skill_lines: liveSkillLines.length,
      skipped: built.skipped,
      warnings: gate.warnings,
      redisPublished,
      limited,
    };
    await finishSyncRun(wowDb, runId, { status: 'succeeded', statsJson: stats, durationMs });
    log.info({ syncVersion, runId, durationMs, redisPublished }, '字典同步成功');

    return { runId, syncVersion, gate, durationMs, redisPublished, stats };
  } catch (error) {
    await dropShadowTables(wowDb, DICT_SCOPE_TABLES).catch((cleanupError: unknown) => {
      log.error({ err: cleanupError }, '清理影子表失败');
    });
    const durationMs = Date.now() - startedAt;
    await finishSyncRun(wowDb, runId, {
      status: 'failed',
      statsJson: { error: error instanceof Error ? error.message : String(error), limited },
      durationMs,
    }).catch((updateError: unknown) => {
      log.error({ err: updateError }, '更新 sync_run 状态失败');
    });
    throw error;
  }
}
