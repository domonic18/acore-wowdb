import type {
  AchievementCategoriesTable,
  AchievementCriteriaTable,
  AchievementsTable,
  CurrenciesTable,
  EventsTable,
  FactionsTable,
  ItemEnchantsTable,
  ItemSetsTable,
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
import { SEARCH_INDEX_COLUMNS } from '../loaders/columns.js';
import { runEntitySync, type EntitySyncResult } from '../loaders/run-entity-sync.js';
import { DICT_CARRY_OVER_OWNERS, DICT_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { buildSyncVersion, insertSyncRun, type TargetEnv } from '../loaders/sync-runs.js';
import type { WowDbClient } from '../loaders/target-db.js';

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

const ITEM_ENCHANT_COLUMNS: readonly (keyof ItemEnchantsTable)[] = [
  'id',
  'name_zh',
  'name_en',
  'gem_item_id',
  'effects_json',
  'req_skill_id',
  'req_skill_value',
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

export interface DictSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  /** 抽样条数（各表按 ID 升序取前 N 条），仅本地验证；带 limit 时守卫不与 DBC / 源库全量比对 */
  readonly limit?: number;
}

export type DictSyncResult = EntitySyncResult;

function byId<T extends { readonly id: number }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => a.id - b.id);
}

/**
 * 字典域端到端同步：13 个 DBC + 源库 game_event + 线上物品 / 法术 / 专业 → 构建 →
 * 影子表写入（9 张字典表 + search_index）→ 质量守卫 → 原子切表。
 * 套装部件 / 加成法术 / 货币物品只物化线上已有实体，skill 检索行按线上 wowdb_skill_lines 逐行生成，
 * 因此全量同步排在 spells / items 之后；物品附魔表（SpellItemEnchantment）整表直落、不依赖线上物品。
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
      itemEnchants: byId(dbc.tables.itemEnchants).slice(0, limit),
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
      itemEnchants: extraction.tables.itemEnchants.length,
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

  return runEntitySync({
    wowDb,
    log,
    scopeTables: DICT_SCOPE_TABLES,
    owners: DICT_CARRY_OVER_OWNERS,
    syncVersion,
    runId,
    startedAt,
    redisUrl: options.redisUrl,
    redisKeyPrefix: options.redisKeyPrefix,
    successMessage: '字典同步成功',
    failedExtra: { limited },
    write: async () => {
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
          itemEnchants: built.itemEnchants.length,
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

      const insertedItemSets = await wowDb.insertMany(
        shadowName('wowdb_item_sets'),
        ITEM_SET_COLUMNS,
        built.itemSets,
      );
      const insertedItemEnchants = await wowDb.insertMany(
        shadowName('wowdb_item_enchants'),
        ITEM_ENCHANT_COLUMNS,
        built.itemEnchants,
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

      return {
        gate: {
          expectedItems: null,
          expectedCreatures: null,
          limited,
          // 空套装 / 部件全缺套装 / 货币物品不在线上是预期跳过，基数按跳过数扣减后再比 98%
          expectedItemSets: limited
            ? null
            : extraction.sourceCounts.itemSets -
              built.skipped.emptyItemSets -
              built.skipped.missingItemSets,
          expectedItemEnchants: limited ? null : extraction.sourceCounts.itemEnchants,
          expectedAchievements: limited ? null : extraction.sourceCounts.achievements,
          expectedFactions: limited ? null : extraction.sourceCounts.factions,
          expectedTitles: limited ? null : extraction.sourceCounts.titles,
          expectedCurrencies: limited
            ? null
            : extraction.sourceCounts.currencies - built.skipped.missingCurrencyItems,
          expectedEvents: limited ? null : extraction.sourceCounts.events,
        },
        stats: {
          // 专业表由法术管道拥有、字典管道只写检索行；站点元信息的 skills 计数需要该键
          skill_lines: liveSkillLines.length,
          skipped: built.skipped,
          limited,
        },
        writeLog: {
          itemSets: insertedItemSets,
          itemEnchants: insertedItemEnchants,
          achievements: insertedAchievements,
          achievementCategories: insertedCategories,
          achievementCriteria: insertedCriteria,
          factions: insertedFactions,
          titles: insertedTitles,
          currencies: insertedCurrencies,
          events: insertedEvents,
          searchIndex: insertedSearch,
        },
      };
    },
  });
}
