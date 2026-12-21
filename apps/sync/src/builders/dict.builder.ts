import type {
  AchievementCategoriesTable,
  AchievementCriteriaTable,
  AchievementsTable,
  CurrenciesTable,
  EventsTable,
  FactionsTable,
  ItemEnchantsTable,
  ItemSetsTable,
  SearchIndexTable,
  TitlesTable,
} from '@acore-wowdb/db';
import {
  CU_FLAGS,
  ITEM_SET_TYPE_NAMES_ZH,
  achievementDetailJsonSchema,
  eventDetailJsonSchema,
  factionDetailJsonSchema,
  itemSetBonusesJsonSchema,
  itemSetItemsJsonSchema,
  titleSourceJsonSchema,
} from '@acore-wowdb/shared';

import type {
  LiveItemDetail,
  LiveSkillLineRef,
  LiveSpellRef,
} from '../extractors/live.extractor.js';
import type { DictDbcTables, GameEventRow } from '../extractors/dict.extractor.js';
import { resolveFactionSide } from '../parsers/faction.js';
import { classifyItemSetType } from '../parsers/item-set.js';

export type ItemSetRecord = ItemSetsTable;
export type ItemEnchantRecord = ItemEnchantsTable;
export type AchievementRecord = AchievementsTable;
export type AchievementCategoryRecord = AchievementCategoriesTable;
export type AchievementCriteriaRecord = AchievementCriteriaTable;
export type FactionRecord = FactionsTable;
export type TitleRecord = TitlesTable;
export type CurrencyRecord = CurrenciesTable;
export type EventRecord = EventsTable;
export type DictSearchIndexRecord = SearchIndexTable;

export interface DictBuildContext {
  readonly liveItems: ReadonlyMap<number, LiveItemDetail>;
  readonly liveSpells: ReadonlyMap<number, LiveSpellRef>;
  readonly liveSkillLines: readonly LiveSkillLineRef[];
}

export interface DictBuildSkipped {
  /** ItemSet.dbc 中无任何部件的空套装（残酷角斗士系列占位） */
  readonly emptyItemSets: number;
  /** 部件全部不在线上物品表 */
  readonly missingItemSets: number;
  readonly missingItemRefs: number;
  readonly missingBonusSpellRefs: number;
  /** referredAchievement 不在 Achievement.dbc 的 criteria（约 196 条遗留行） */
  readonly orphanCriteria: number;
  /** 货币对应物品不在线上 */
  readonly missingCurrencyItems: number;
  /** CurrencyTypes.categoryId 未命中 CurrencyCategory.dbc */
  readonly currencyWithoutCategory: number;
}

export interface BuildDictRecordsResult {
  readonly itemSets: ItemSetRecord[];
  readonly itemEnchants: ItemEnchantRecord[];
  readonly achievements: AchievementRecord[];
  readonly achievementCategories: AchievementCategoryRecord[];
  readonly achievementCriteria: AchievementCriteriaRecord[];
  readonly factions: FactionRecord[];
  readonly titles: TitleRecord[];
  readonly currencies: CurrencyRecord[];
  readonly events: EventRecord[];
  readonly searchIndex: DictSearchIndexRecord[];
  readonly skipped: DictBuildSkipped;
}

const NAME_MAX = 160;
const CATEGORY_NAME_MAX = 64;
const CATEGORY_NAME_LONG_MAX = 128;
const ICON_MAX = 64;
const SUB_TEXT_MAX = 255;
const REWARD_MAX = 255;
const DESCRIPTION_MAX = 1024;

/** item_template.AllowableClass = -1 表示全职业，落库为无符号全 1 */
const ALL_CLASSES_MASK = 0xffffffff;
/** TC ACHIEVEMENT_FLAG_COUNTER：统计计数器（客户端「统计信息」页），列表屏蔽但直达可见 */
const ACHIEVEMENT_FLAG_COUNTER = 0x1;

/**
 * 组装字典域全部表：item_sets / item_enchants / achievements / achievement_categories / achievement_criteria /
 * factions / titles / currencies / events + search_index（achievement / item_set / faction / title /
 * currency / event / skill）。
 * 套装部件与加成法术、货币物品只物化线上已有实体；skill 检索行按线上 wowdb_skill_lines 逐行生成。
 * 纯函数：零数据库 / 零文件 I/O。
 */
export function buildDictRecords(
  tables: DictDbcTables,
  events: readonly GameEventRow[],
  ctx: DictBuildContext,
): BuildDictRecordsResult {
  const itemSets: ItemSetRecord[] = [];
  const itemEnchants: ItemEnchantRecord[] = [];
  const achievements: AchievementRecord[] = [];
  const achievementCategories: AchievementCategoryRecord[] = [];
  const achievementCriteria: AchievementCriteriaRecord[] = [];
  const factions: FactionRecord[] = [];
  const titles: TitleRecord[] = [];
  const currencies: CurrencyRecord[] = [];
  const eventRecords: EventRecord[] = [];
  const searchIndex: DictSearchIndexRecord[] = [];
  const skipped: { -readonly [K in keyof DictBuildSkipped]: DictBuildSkipped[K] } = {
    emptyItemSets: 0,
    missingItemSets: 0,
    missingItemRefs: 0,
    missingBonusSpellRefs: 0,
    orphanCriteria: 0,
    missingCurrencyItems: 0,
    currencyWithoutCategory: 0,
  };

  // ---------- 套装 ----------
  for (const row of tables.itemSets) {
    if (row.itemIds.length === 0) {
      skipped.emptyItemSets += 1;
      continue;
    }
    const pieces: ReturnType<typeof buildPiece>[] = [];
    let classMask = 0;
    let minItemLevel = 0;
    let maxItemLevel = 0;
    for (const itemId of row.itemIds) {
      const item = ctx.liveItems.get(itemId);
      if (!item) {
        skipped.missingItemRefs += 1;
        continue;
      }
      pieces.push(buildPiece(item));
      if (item.classMask === 0 || item.classMask === ALL_CLASSES_MASK) classMask = ALL_CLASSES_MASK;
      else if (classMask !== ALL_CLASSES_MASK) classMask = (classMask | item.classMask) >>> 0;
      minItemLevel = minItemLevel === 0 ? item.itemLevel : Math.min(minItemLevel, item.itemLevel);
      maxItemLevel = Math.max(maxItemLevel, item.itemLevel);
    }
    if (pieces.length === 0) {
      skipped.missingItemSets += 1;
      continue;
    }

    const bonuses = [];
    for (const bonus of row.bonuses) {
      const spell = ctx.liveSpells.get(bonus.spellId);
      if (!spell) {
        skipped.missingBonusSpellRefs += 1;
        continue;
      }
      bonuses.push({
        threshold: bonus.threshold,
        spellId: bonus.spellId,
        spellNameZh: spell.nameZh.slice(0, NAME_MAX),
        spellNameEn: spell.nameEn.slice(0, NAME_MAX),
        spellIcon: spell.icon.slice(0, ICON_MAX),
        spellDescriptionZh: (spell.descriptionZh ?? '').slice(0, DESCRIPTION_MAX),
      });
    }

    const nameZh = row.nameZh.slice(0, NAME_MAX);
    const setType = classifyItemSetType({
      nameZh: row.nameZh,
      requiredSkillId: row.requiredSkillId,
      pieceCount: pieces.length,
      maxItemLevel,
    });
    itemSets.push({
      id: row.id,
      name_zh: nameZh,
      name_en: '',
      class_mask: classMask === 0 ? ALL_CLASSES_MASK : classMask,
      set_type: setType,
      min_item_level: minItemLevel,
      max_item_level: maxItemLevel,
      piece_count: pieces.length,
      items_json: itemSetItemsJsonSchema.parse({
        requiredSkillId: row.requiredSkillId,
        requiredSkillRank: row.requiredSkillLevel,
        pieces,
      }),
      bonuses_json: itemSetBonusesJsonSchema.parse(bonuses),
    });
    searchIndex.push({
      entity_type: 'item_set',
      entity_id: row.id,
      name_zh: nameZh,
      name_en: '',
      sub_text_zh: ITEM_SET_TYPE_NAMES_ZH[setType].slice(0, SUB_TEXT_MAX),
      icon: pieces[0]?.icon ?? '',
      quality: -1,
      item_level: maxItemLevel,
      req_level: 0,
      cu_flags: 0,
      popularity: pieces.length * 10 + Math.min(maxItemLevel, 300),
    });
  }

  // ---------- 物品附魔（SpellItemEnchantment：镶孔奖励 / 附魔名称） ----------
  // 整表直落、不依赖线上物品：gem_item_id 指向的宝石不在线上时服务端自行回退占位
  for (const row of tables.itemEnchants) {
    itemEnchants.push({
      id: row.id,
      name_zh: row.nameZh.slice(0, NAME_MAX),
      name_en: '',
      gem_item_id: row.gemItemId,
      effects_json: row.effects.map((effect) => ({
        effect: effect.effect,
        pointsMin: effect.pointsMin,
        pointsMax: effect.pointsMax,
        arg: effect.arg,
      })),
      req_skill_id: row.reqSkillId,
      req_skill_value: row.reqSkillValue,
    });
  }

  // ---------- 成就 ----------
  for (const row of tables.achievementCategories) {
    achievementCategories.push({
      id: row.id,
      parent_id: row.parentId,
      name_zh: row.nameZh.slice(0, CATEGORY_NAME_LONG_MAX),
      name_en: '',
      ui_order: row.sortIndex,
    });
  }
  const categoryById = new Map(tables.achievementCategories.map((row) => [row.id, row] as const));
  const achievementIds = new Set(tables.achievements.map((row) => row.id));
  for (const row of tables.achievements) {
    const category = categoryById.get(row.categoryId);
    // 19 条计数器成就无标题：退回描述，再退回 ID 占位，保证名称非空率 100%
    const nameZh = (row.titleZh || row.descriptionZh || `成就 #${row.id}`).slice(0, NAME_MAX);
    const cuFlags =
      (row.flags & ACHIEVEMENT_FLAG_COUNTER) !== 0 ? CU_FLAGS.EXCLUDE_FOR_LISTVIEW : 0;
    const icon = (tables.spellIcons.get(row.iconId) ?? '').slice(0, ICON_MAX);
    achievements.push({
      id: row.id,
      name_zh: nameZh,
      name_en: '',
      description_zh: row.descriptionZh || null,
      category_id: row.categoryId,
      parent_category_id: category && category.parentId !== null ? category.parentId : null,
      points: row.points,
      side: row.faction === 1 ? 1 : row.faction === 0 ? 2 : 3,
      icon,
      reward_zh: row.rewardZh.slice(0, REWARD_MAX),
      prev_achievement_id:
        row.superceded > 0 && achievementIds.has(row.superceded) ? row.superceded : null,
      achievement_flags: row.flags,
      cu_flags: cuFlags,
      detail_json: achievementDetailJsonSchema.parse({
        instanceId: row.mapId > 0 ? row.mapId : 0,
        uiOrder: row.uiOrder,
        minimumCriteria: row.minimumCriteria,
        sharesCriteria: row.sharesCriteria,
      }),
    });
    searchIndex.push({
      entity_type: 'achievement',
      entity_id: row.id,
      name_zh: nameZh,
      name_en: '',
      sub_text_zh: (category?.nameZh ?? '').slice(0, SUB_TEXT_MAX),
      icon,
      quality: -1,
      item_level: 0,
      req_level: 0,
      cu_flags: cuFlags,
      popularity: cuFlags !== 0 ? 0 : row.points + (icon ? 10 : 0),
    });
  }
  for (const row of tables.achievementCriteria) {
    if (!achievementIds.has(row.achievementId)) {
      skipped.orphanCriteria += 1;
      continue;
    }
    achievementCriteria.push({
      id: row.id,
      achievement_id: row.achievementId,
      criteria_type: row.criteriaType,
      asset_id: row.assetId,
      quantity: row.quantity,
      description_zh: row.descriptionZh.slice(0, REWARD_MAX),
      order_index: row.orderIndex,
    });
  }

  // ---------- 阵营 ----------
  const factionIds = new Set(tables.factions.map((row) => row.id));
  for (const row of tables.factions) {
    const hasRep = row.reputationListId > 0;
    const nameZh = row.nameZh.slice(0, NAME_MAX);
    factions.push({
      id: row.id,
      parent_faction_id:
        row.parentFactionId > 0 && factionIds.has(row.parentFactionId) ? row.parentFactionId : null,
      name_zh: nameZh,
      name_en: '',
      description_zh: row.descriptionZh || null,
      side: resolveFactionSide(row.raceMasks, row.baseRepValues),
      category_id: hasRep ? row.reputationListId : null,
      detail_json: factionDetailJsonSchema.parse({
        reputationListId: row.reputationListId,
        baseRepValues: row.baseRepValues,
        repFlags: row.repFlags,
        raceMasks: row.raceMasks,
        spilloverRateIn: row.spilloverRateIn,
        spilloverRateOut: row.spilloverRateOut,
        spilloverMaxRankIn: row.spilloverMaxRankIn,
        parentFactionCap: row.parentFactionCap,
      }),
    });
    // 无声望条的阵营（纳迦 / 玩家阵营等）列表屏蔽但直达可见
    searchIndex.push({
      entity_type: 'faction',
      entity_id: row.id,
      name_zh: nameZh,
      name_en: '',
      sub_text_zh: '',
      icon: '',
      quality: -1,
      item_level: 0,
      req_level: 0,
      cu_flags: hasRep ? 0 : CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
      popularity: hasRep ? 50 : 0,
    });
  }

  // ---------- 头衔 ----------
  for (const row of tables.titles) {
    const nameZh = row.nameMaleZh.slice(0, NAME_MAX);
    titles.push({
      id: row.id,
      name_male_zh: nameZh,
      name_female_zh: (row.nameFemaleZh || row.nameMaleZh).slice(0, NAME_MAX),
      name_en: '',
      side: 3,
      source_json: titleSourceJsonSchema.parse({
        conditionId: row.conditionId,
        maskId: row.maskId,
      }),
    });
    searchIndex.push({
      entity_type: 'title',
      entity_id: row.id,
      name_zh: nameZh,
      name_en: '',
      sub_text_zh: '',
      icon: '',
      quality: -1,
      item_level: 0,
      req_level: 0,
      cu_flags: 0,
      popularity: 40,
    });
  }

  // ---------- 货币 ----------
  for (const row of tables.currencyTypes) {
    const item = ctx.liveItems.get(row.itemId);
    if (!item) {
      skipped.missingCurrencyItems += 1;
      continue;
    }
    const categoryNameZh = tables.currencyCategoryNames.get(row.categoryId) ?? '';
    if (!categoryNameZh) skipped.currencyWithoutCategory += 1;
    const nameZh = (item.nameZh || `货币 #${row.id}`).slice(0, NAME_MAX);
    currencies.push({
      id: row.id,
      item_id: row.itemId,
      category_id: categoryNameZh ? row.categoryId : null,
      category_name_zh: categoryNameZh.slice(0, CATEGORY_NAME_MAX),
      category_name_en: '',
      name_zh: nameZh,
      name_en: item.nameEn.slice(0, NAME_MAX),
      icon: item.icon.slice(0, ICON_MAX),
      description_zh: item.descriptionZh,
    });
    searchIndex.push({
      entity_type: 'currency',
      entity_id: row.id,
      name_zh: nameZh,
      name_en: item.nameEn.slice(0, NAME_MAX),
      sub_text_zh: categoryNameZh.slice(0, SUB_TEXT_MAX),
      icon: item.icon.slice(0, ICON_MAX),
      quality: -1,
      item_level: 0,
      req_level: 0,
      cu_flags: 0,
      popularity: 60,
    });
  }

  // ---------- 事件 ----------
  const holidayById = new Map(tables.holidays.map((row) => [row.id, row] as const));
  for (const row of events) {
    const holiday = row.holiday > 0 ? holidayById.get(row.holiday) : undefined;
    const holidayNameZh = holiday ? (tables.holidayNames.get(holiday.holidayNameId) ?? '') : '';
    const description = row.description;
    const nameZh = (holidayNameZh || description || `事件 #${row.eventEntry}`).slice(0, NAME_MAX);
    const icon = (holiday?.textures[0] ?? '').slice(0, ICON_MAX);
    eventRecords.push({
      id: row.eventEntry,
      holiday_id: row.holiday,
      name_zh: nameZh,
      name_en: description.slice(0, NAME_MAX),
      description_zh: holiday
        ? tables.holidayDescriptions.get(holiday.holidayDescriptionId) || null
        : null,
      icon,
      detail_json: eventDetailJsonSchema.parse({
        // AC 列名拼写为 occurence，单位分钟
        occurrenceSec: row.occurence * 60,
        lengthSec: row.length * 60,
        holidayStage: row.holidayStage,
        worldEvent: row.worldEvent,
        announce: row.announce,
      }),
    });
    searchIndex.push({
      entity_type: 'event',
      entity_id: row.eventEntry,
      name_zh: nameZh,
      name_en: description.slice(0, NAME_MAX),
      sub_text_zh: '',
      icon,
      quality: -1,
      item_level: 0,
      req_level: 0,
      cu_flags: 0,
      popularity: 50,
    });
  }

  // ---------- 专业（检索行；字典表由法术管道维护） ----------
  for (const line of ctx.liveSkillLines) {
    searchIndex.push({
      entity_type: 'skill',
      entity_id: line.id,
      name_zh: line.nameZh,
      name_en: line.nameEn,
      sub_text_zh: line.categoryNameZh.slice(0, SUB_TEXT_MAX),
      icon: line.icon,
      quality: -1,
      item_level: 0,
      req_level: 0,
      cu_flags: 0,
      popularity: 40,
    });
  }

  searchIndex.sort((a, b) =>
    a.entity_type === b.entity_type
      ? a.entity_id - b.entity_id
      : a.entity_type.localeCompare(b.entity_type),
  );

  return {
    itemSets,
    itemEnchants,
    achievements,
    achievementCategories,
    achievementCriteria,
    factions,
    titles,
    currencies,
    events: eventRecords,
    searchIndex,
    skipped,
  };
}

function buildPiece(item: LiveItemDetail) {
  return {
    itemId: item.id,
    nameZh: item.nameZh.slice(0, NAME_MAX),
    nameEn: item.nameEn.slice(0, NAME_MAX),
    icon: item.icon.slice(0, ICON_MAX),
    quality: item.quality,
    itemLevel: item.itemLevel,
    reqLevel: item.requiredLevel,
    inventoryType: item.inventoryType,
  };
}
