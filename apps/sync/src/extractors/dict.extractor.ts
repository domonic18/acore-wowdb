import { createHash } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';

import type { DbcSource, OpenedDbc } from './dbc/dbc-source.js';
import {
  ACHIEVEMENT_CATEGORY_FIELDS,
  ACHIEVEMENT_CATEGORY_LAYOUT,
  ACHIEVEMENT_CRITERIA_FIELDS,
  ACHIEVEMENT_CRITERIA_LAYOUT,
  ACHIEVEMENT_FIELDS,
  ACHIEVEMENT_LAYOUT,
  CHAR_TITLES_FIELDS,
  CHAR_TITLES_LAYOUT,
  CURRENCY_CATEGORY_FIELDS,
  CURRENCY_CATEGORY_LAYOUT,
  CURRENCY_TYPES_FIELDS,
  CURRENCY_TYPES_LAYOUT,
  FACTION_FIELDS,
  FACTION_LAYOUT,
  HOLIDAY_DESCRIPTIONS_FIELDS,
  HOLIDAY_DESCRIPTIONS_LAYOUT,
  HOLIDAY_NAMES_FIELDS,
  HOLIDAY_NAMES_LAYOUT,
  HOLIDAYS_FIELDS,
  HOLIDAYS_LAYOUT,
  ITEM_SET_FIELDS,
  ITEM_SET_LAYOUT,
  SPELL_ICON_FIELDS,
  SPELL_ICON_LAYOUT,
  SPELL_ITEM_ENCHANTMENT_FIELDS,
  SPELL_ITEM_ENCHANTMENT_LAYOUT,
} from './dbc/layouts.js';
import type { WorldDbClient } from './world-db.js';

export interface ItemSetRow {
  readonly id: number;
  readonly nameZh: string;
  /** 非零的部件物品 ID（按 DBC 槽位顺序） */
  readonly itemIds: readonly number[];
  /** Bonus 与 BonusThreshold 同槽位成对；阈值 0 的槽位跳过 */
  readonly bonuses: readonly { readonly threshold: number; readonly spellId: number }[];
  readonly requiredSkillId: number;
  readonly requiredSkillLevel: number;
}

export interface ItemEnchantEffectRow {
  readonly effect: number;
  readonly pointsMin: number;
  readonly pointsMax: number;
  /** 效果参数（Effect 5 = 加属性时为 ItemModType） */
  readonly arg: number;
}

export interface ItemEnchantRow {
  readonly id: number;
  readonly nameZh: string;
  /** 宝石 / 附魔物品对应的物品 ID；非宝石行为 0 → null */
  readonly gemItemId: number | null;
  /** 仅保留 Effect 非 0 的槽位 */
  readonly effects: readonly ItemEnchantEffectRow[];
  readonly reqSkillId: number;
  readonly reqSkillValue: number;
}

export interface AchievementCategoryRow {
  readonly id: number;
  /** ParentID = -1 的根分类落 null */
  readonly parentId: number | null;
  readonly nameZh: string;
  readonly sortIndex: number;
}

export interface AchievementRow {
  readonly id: number;
  /** -1 双方 / 0 部落 / 1 联盟 */
  readonly faction: number;
  readonly mapId: number;
  /** 被本成就替代的旧成就 ID；0 表示无 */
  readonly superceded: number;
  readonly descriptionZh: string;
  readonly titleZh: string;
  readonly categoryId: number;
  readonly points: number;
  readonly uiOrder: number;
  readonly flags: number;
  readonly rewardZh: string;
  readonly minimumCriteria: number;
  readonly sharesCriteria: number;
  /** SpellIcon.dbc 索引；0 表示无图标 */
  readonly iconId: number;
}

export interface AchievementCriteriaRow {
  readonly id: number;
  readonly achievementId: number;
  readonly criteriaType: number;
  readonly assetId: number;
  readonly quantity: number;
  readonly descriptionZh: string;
  readonly orderIndex: number;
}

export interface FactionRow {
  readonly id: number;
  readonly reputationListId: number;
  readonly parentFactionId: number;
  readonly nameZh: string;
  readonly descriptionZh: string;
  readonly raceMasks: readonly number[];
  readonly classMasks: readonly number[];
  readonly baseRepValues: readonly number[];
  readonly repFlags: readonly number[];
  readonly spilloverRateIn: number;
  readonly spilloverRateOut: number;
  readonly spilloverMaxRankIn: number;
  readonly parentFactionCap: number;
}

export interface TitleRow {
  readonly id: number;
  readonly conditionId: number;
  readonly nameMaleZh: string;
  readonly nameFemaleZh: string;
  readonly maskId: number;
}

export interface CurrencyTypeRow {
  readonly id: number;
  readonly itemId: number;
  readonly categoryId: number;
}

export interface HolidayRow {
  readonly id: number;
  readonly holidayNameId: number;
  readonly holidayDescriptionId: number;
  /** TextureFilename、TextureFilename_1..3 的非空贴图名（去路径、小写），供图标取首个 */
  readonly textures: readonly string[];
}

export interface DictDbcTables {
  readonly itemSets: readonly ItemSetRow[];
  readonly itemEnchants: readonly ItemEnchantRow[];
  readonly achievements: readonly AchievementRow[];
  readonly achievementCategories: readonly AchievementCategoryRow[];
  readonly achievementCriteria: readonly AchievementCriteriaRow[];
  readonly factions: readonly FactionRow[];
  readonly titles: readonly TitleRow[];
  readonly currencyTypes: readonly CurrencyTypeRow[];
  /** CurrencyCategory ID → zhCN 分类名 */
  readonly currencyCategoryNames: ReadonlyMap<number, string>;
  readonly holidays: readonly HolidayRow[];
  /** HolidayNames ID → zhCN 节日名 */
  readonly holidayNames: ReadonlyMap<number, string>;
  /** HolidayDescriptions ID → zhCN 节日描述 */
  readonly holidayDescriptions: ReadonlyMap<number, string>;
  /** SpellIcon ID → 小写裸图标名（去掉 `Interface\Icons\`） */
  readonly spellIcons: ReadonlyMap<number, string>;
}

/** 源库 / DBC 行数：守卫 98% 下限的基数 */
export interface DictSourceCounts {
  readonly itemSets: number;
  readonly itemEnchants: number;
  readonly achievements: number;
  readonly factions: number;
  readonly titles: number;
  readonly currencies: number;
  readonly events: number;
}

export interface GameEventRow {
  readonly eventEntry: number;
  /** AC 列名拼写为 occurence（分钟） */
  readonly occurence: number;
  readonly length: number;
  readonly holiday: number;
  readonly holidayStage: number;
  readonly description: string;
  readonly worldEvent: number;
  readonly announce: number;
}

export interface DictExtractionResult {
  readonly tables: DictDbcTables;
  readonly dbcFingerprint: string;
  readonly sourceAnchor: string;
  readonly sourceCounts: DictSourceCounts;
}

const TEXTURE_PREFIX = /^interface\\[a-z]+\\/i;
const ICON_PREFIX = /^interface\\icons\\/i;

/**
 * 解析字典 DBC 为纯内存表。纯函数：零数据库 / 零文件 I/O。
 * 本服 DBC 仅 zhCN 有值，`name_en` 留空；事件英文名取自 game_event.description。
 */
export function parseDictDbcTables(
  itemSet: OpenedDbc,
  spellItemEnchantment: OpenedDbc,
  achievement: OpenedDbc,
  achievementCategory: OpenedDbc,
  achievementCriteria: OpenedDbc,
  faction: OpenedDbc,
  charTitles: OpenedDbc,
  currencyTypes: OpenedDbc,
  currencyCategory: OpenedDbc,
  holidays: OpenedDbc,
  holidayNames: OpenedDbc,
  holidayDescriptions: OpenedDbc,
  spellIcon: OpenedDbc,
): DictDbcTables {
  const itemSets: ItemSetRow[] = [];
  for (let row = 0; row < itemSet.table.rowCount; row++) {
    const itemIds: number[] = [];
    for (let slot = 0; slot < ITEM_SET_FIELDS.ITEM_SLOTS; slot++) {
      const itemId = itemSet.table.uint32(row, ITEM_SET_FIELDS.ITEM_ID_1 + slot);
      if (itemId > 0) itemIds.push(itemId);
    }
    const bonuses: { threshold: number; spellId: number }[] = [];
    for (let slot = 0; slot < ITEM_SET_FIELDS.BONUS_SLOTS; slot++) {
      const spellId = itemSet.table.uint32(row, ITEM_SET_FIELDS.BONUS_1 + slot);
      const threshold = itemSet.table.uint32(row, ITEM_SET_FIELDS.BONUS_THRESHOLD_1 + slot);
      if (spellId > 0 && threshold > 0) bonuses.push({ threshold, spellId });
    }
    itemSets.push({
      id: itemSet.table.uint32(row, ITEM_SET_FIELDS.ID),
      nameZh: itemSet.table.string(row, ITEM_SET_FIELDS.NAME_ZH_CN).trim(),
      itemIds,
      bonuses,
      requiredSkillId: itemSet.table.uint32(row, ITEM_SET_FIELDS.REQUIRED_SKILL_ID),
      requiredSkillLevel: itemSet.table.uint32(row, ITEM_SET_FIELDS.REQUIRED_SKILL_LEVEL),
    });
  }

  const itemEnchants: ItemEnchantRow[] = [];
  for (let row = 0; row < spellItemEnchantment.table.rowCount; row++) {
    const effects: ItemEnchantEffectRow[] = [];
    for (let slot = 0; slot < SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_SLOTS; slot++) {
      const effect = spellItemEnchantment.table.uint32(
        row,
        SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_1 + slot,
      );
      if (effect === 0) continue;
      effects.push({
        effect,
        pointsMin: spellItemEnchantment.table.int32(
          row,
          SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_POINTS_MIN_1 + slot,
        ),
        pointsMax: spellItemEnchantment.table.int32(
          row,
          SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_POINTS_MAX_1 + slot,
        ),
        arg: spellItemEnchantment.table.uint32(
          row,
          SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_ARG_1 + slot,
        ),
      });
    }
    const gemItemId = spellItemEnchantment.table.uint32(
      row,
      SPELL_ITEM_ENCHANTMENT_FIELDS.SRC_ITEM_ID,
    );
    itemEnchants.push({
      id: spellItemEnchantment.table.uint32(row, SPELL_ITEM_ENCHANTMENT_FIELDS.ID),
      nameZh: spellItemEnchantment.table
        .string(row, SPELL_ITEM_ENCHANTMENT_FIELDS.NAME_ZH_CN)
        .trim(),
      gemItemId: gemItemId > 0 ? gemItemId : null,
      effects,
      reqSkillId: spellItemEnchantment.table.uint32(
        row,
        SPELL_ITEM_ENCHANTMENT_FIELDS.REQUIRED_SKILL_ID,
      ),
      reqSkillValue: spellItemEnchantment.table.uint32(
        row,
        SPELL_ITEM_ENCHANTMENT_FIELDS.REQUIRED_SKILL_RANK,
      ),
    });
  }

  const achievementCategories: AchievementCategoryRow[] = [];
  for (let row = 0; row < achievementCategory.table.rowCount; row++) {
    const parent = achievementCategory.table.int32(row, ACHIEVEMENT_CATEGORY_FIELDS.PARENT_ID);
    achievementCategories.push({
      id: achievementCategory.table.uint32(row, ACHIEVEMENT_CATEGORY_FIELDS.ID),
      parentId: parent >= 0 ? parent : null,
      nameZh: achievementCategory.table.string(row, ACHIEVEMENT_CATEGORY_FIELDS.NAME_ZH_CN).trim(),
      sortIndex: achievementCategory.table.uint32(row, ACHIEVEMENT_CATEGORY_FIELDS.SORT_INDEX),
    });
  }

  const achievements: AchievementRow[] = [];
  for (let row = 0; row < achievement.table.rowCount; row++) {
    achievements.push({
      id: achievement.table.uint32(row, ACHIEVEMENT_FIELDS.ID),
      faction: achievement.table.int32(row, ACHIEVEMENT_FIELDS.FACTION),
      mapId: achievement.table.int32(row, ACHIEVEMENT_FIELDS.MAP_ID),
      superceded: achievement.table.uint32(row, ACHIEVEMENT_FIELDS.SUPERCEDED),
      descriptionZh: achievement.table.string(row, ACHIEVEMENT_FIELDS.DESCRIPTION_ZH_CN).trim(),
      titleZh: achievement.table.string(row, ACHIEVEMENT_FIELDS.TITLE_ZH_CN).trim(),
      categoryId: achievement.table.uint32(row, ACHIEVEMENT_FIELDS.CATEGORY),
      points: achievement.table.uint32(row, ACHIEVEMENT_FIELDS.POINTS),
      uiOrder: achievement.table.uint32(row, ACHIEVEMENT_FIELDS.UI_ORDER),
      flags: achievement.table.uint32(row, ACHIEVEMENT_FIELDS.FLAGS),
      rewardZh: achievement.table.string(row, ACHIEVEMENT_FIELDS.REWARD_ZH_CN).trim(),
      minimumCriteria: achievement.table.uint32(row, ACHIEVEMENT_FIELDS.MINIMUM_CRITERIA),
      sharesCriteria: achievement.table.uint32(row, ACHIEVEMENT_FIELDS.SHARES_CRITERIA),
      iconId: achievement.table.uint32(row, ACHIEVEMENT_FIELDS.ICON_ID),
    });
  }

  const criteriaRows: AchievementCriteriaRow[] = [];
  for (let row = 0; row < achievementCriteria.table.rowCount; row++) {
    criteriaRows.push({
      id: achievementCriteria.table.uint32(row, ACHIEVEMENT_CRITERIA_FIELDS.ID),
      achievementId: achievementCriteria.table.uint32(
        row,
        ACHIEVEMENT_CRITERIA_FIELDS.REFERRED_ACHIEVEMENT,
      ),
      criteriaType: achievementCriteria.table.uint32(row, ACHIEVEMENT_CRITERIA_FIELDS.TYPE),
      assetId: achievementCriteria.table.uint32(row, ACHIEVEMENT_CRITERIA_FIELDS.ASSET),
      quantity: achievementCriteria.table.uint32(row, ACHIEVEMENT_CRITERIA_FIELDS.QUANTITY),
      descriptionZh: achievementCriteria.table
        .string(row, ACHIEVEMENT_CRITERIA_FIELDS.DESCRIPTION_ZH_CN)
        .trim(),
      orderIndex: achievementCriteria.table.uint32(row, ACHIEVEMENT_CRITERIA_FIELDS.UI_ORDER),
    });
  }

  const factions: FactionRow[] = [];
  for (let row = 0; row < faction.table.rowCount; row++) {
    factions.push({
      id: faction.table.uint32(row, FACTION_FIELDS.ID),
      reputationListId: faction.table.int32(row, FACTION_FIELDS.REPUTATION_LIST_ID),
      parentFactionId: faction.table.uint32(row, FACTION_FIELDS.PARENT_FACTION_ID),
      nameZh: faction.table.string(row, FACTION_FIELDS.NAME_ZH_CN).trim(),
      descriptionZh: faction.table.string(row, FACTION_FIELDS.DESCRIPTION_ZH_CN).trim(),
      raceMasks: Array.from({ length: 4 }, (_, i) =>
        faction.table.uint32(row, FACTION_FIELDS.BASE_REP_RACE_MASK_1 + i),
      ),
      classMasks: Array.from({ length: 4 }, (_, i) =>
        faction.table.uint32(row, FACTION_FIELDS.BASE_REP_RACE_MASK_1 + 4 + i),
      ),
      baseRepValues: Array.from({ length: 4 }, (_, i) =>
        faction.table.int32(row, FACTION_FIELDS.BASE_REP_VALUE_1 + i),
      ),
      repFlags: Array.from({ length: 4 }, (_, i) =>
        faction.table.uint32(row, FACTION_FIELDS.REPUTATION_FLAGS_1 + i),
      ),
      spilloverRateIn: faction.table.float(row, FACTION_FIELDS.SPILLOVER_RATE_IN),
      spilloverRateOut: faction.table.float(row, FACTION_FIELDS.SPILLOVER_RATE_OUT),
      spilloverMaxRankIn: faction.table.uint32(row, FACTION_FIELDS.SPILLOVER_MAX_RANK_IN),
      parentFactionCap: faction.table.uint32(row, FACTION_FIELDS.PARENT_FACTION_CAP),
    });
  }

  const titles: TitleRow[] = [];
  for (let row = 0; row < charTitles.table.rowCount; row++) {
    titles.push({
      id: charTitles.table.uint32(row, CHAR_TITLES_FIELDS.ID),
      conditionId: charTitles.table.uint32(row, CHAR_TITLES_FIELDS.CONDITION_ID),
      nameMaleZh: charTitles.table.string(row, CHAR_TITLES_FIELDS.MALE_NAME_ZH_CN).trim(),
      nameFemaleZh: charTitles.table.string(row, CHAR_TITLES_FIELDS.FEMALE_NAME_ZH_CN).trim(),
      maskId: charTitles.table.uint32(row, CHAR_TITLES_FIELDS.MASK_ID),
    });
  }

  const currencyRows: CurrencyTypeRow[] = [];
  for (let row = 0; row < currencyTypes.table.rowCount; row++) {
    currencyRows.push({
      id: currencyTypes.table.uint32(row, CURRENCY_TYPES_FIELDS.ID),
      itemId: currencyTypes.table.uint32(row, CURRENCY_TYPES_FIELDS.ITEM_ID),
      categoryId: currencyTypes.table.uint32(row, CURRENCY_TYPES_FIELDS.CATEGORY_ID),
    });
  }

  const currencyCategoryNames = new Map<number, string>();
  for (let row = 0; row < currencyCategory.table.rowCount; row++) {
    const name = currencyCategory.table.string(row, CURRENCY_CATEGORY_FIELDS.NAME_ZH_CN).trim();
    if (name) {
      currencyCategoryNames.set(
        currencyCategory.table.uint32(row, CURRENCY_CATEGORY_FIELDS.ID),
        name,
      );
    }
  }

  const holidayRows: HolidayRow[] = [];
  for (let row = 0; row < holidays.table.rowCount; row++) {
    const textures: string[] = [];
    for (const field of [
      HOLIDAYS_FIELDS.TEXTURE_FILENAME,
      HOLIDAYS_FIELDS.TEXTURE_FILENAME_1,
      HOLIDAYS_FIELDS.TEXTURE_FILENAME_1 + 1,
      HOLIDAYS_FIELDS.TEXTURE_FILENAME_1 + 2,
    ]) {
      const raw = holidays.table.string(row, field).trim();
      if (raw) textures.push(raw.replace(TEXTURE_PREFIX, '').toLowerCase());
    }
    holidayRows.push({
      id: holidays.table.uint32(row, HOLIDAYS_FIELDS.ID),
      holidayNameId: holidays.table.uint32(row, HOLIDAYS_FIELDS.HOLIDAY_NAME_ID),
      holidayDescriptionId: holidays.table.uint32(row, HOLIDAYS_FIELDS.HOLIDAY_DESCRIPTION_ID),
      textures,
    });
  }

  const holidayNameMap = new Map<number, string>();
  for (let row = 0; row < holidayNames.table.rowCount; row++) {
    const name = holidayNames.table.string(row, HOLIDAY_NAMES_FIELDS.NAME_ZH_CN).trim();
    if (name) {
      holidayNameMap.set(holidayNames.table.uint32(row, HOLIDAY_NAMES_FIELDS.ID), name);
    }
  }

  const holidayDescriptionMap = new Map<number, string>();
  for (let row = 0; row < holidayDescriptions.table.rowCount; row++) {
    const text = holidayDescriptions.table
      .string(row, HOLIDAY_DESCRIPTIONS_FIELDS.DESCRIPTION_ZH_CN)
      .trim();
    if (text) {
      holidayDescriptionMap.set(
        holidayDescriptions.table.uint32(row, HOLIDAY_DESCRIPTIONS_FIELDS.ID),
        text,
      );
    }
  }

  const spellIcons = new Map<number, string>();
  for (let row = 0; row < spellIcon.table.rowCount; row++) {
    const raw = spellIcon.table.string(row, SPELL_ICON_FIELDS.TEXTURE_FILENAME).trim();
    if (raw) {
      spellIcons.set(
        spellIcon.table.uint32(row, SPELL_ICON_FIELDS.ID),
        raw.replace(ICON_PREFIX, '').toLowerCase(),
      );
    }
  }

  return {
    itemSets,
    itemEnchants,
    achievements,
    achievementCategories,
    achievementCriteria: criteriaRows,
    factions,
    titles,
    currencyTypes: currencyRows,
    currencyCategoryNames,
    holidays: holidayRows,
    holidayNames: holidayNameMap,
    holidayDescriptions: holidayDescriptionMap,
    spellIcons,
  };
}

export async function extractDictDbcTables(dbcSource: DbcSource): Promise<{
  readonly tables: DictDbcTables;
  readonly dbcFingerprint: string;
  readonly sourceCounts: DictSourceCounts;
}> {
  const [
    itemSet,
    spellItemEnchantment,
    achievement,
    achievementCategory,
    achievementCriteria,
    faction,
    charTitles,
    currencyTypes,
    currencyCategory,
    holidays,
    holidayNames,
    holidayDescriptions,
    spellIcon,
  ] = await Promise.all([
    dbcSource.open(ITEM_SET_LAYOUT),
    dbcSource.open(SPELL_ITEM_ENCHANTMENT_LAYOUT),
    dbcSource.open(ACHIEVEMENT_LAYOUT),
    dbcSource.open(ACHIEVEMENT_CATEGORY_LAYOUT),
    dbcSource.open(ACHIEVEMENT_CRITERIA_LAYOUT),
    dbcSource.open(FACTION_LAYOUT),
    dbcSource.open(CHAR_TITLES_LAYOUT),
    dbcSource.open(CURRENCY_TYPES_LAYOUT),
    dbcSource.open(CURRENCY_CATEGORY_LAYOUT),
    dbcSource.open(HOLIDAYS_LAYOUT),
    dbcSource.open(HOLIDAY_NAMES_LAYOUT),
    dbcSource.open(HOLIDAY_DESCRIPTIONS_LAYOUT),
    dbcSource.open(SPELL_ICON_LAYOUT),
  ]);

  // 指纹列宽 64：ItemSet 全量指纹 + 其余 12 个文件各自前 8 位再整体哈希
  const miscFingerprint = createHash('sha256')
    .update(
      [
        spellItemEnchantment,
        achievement,
        achievementCategory,
        achievementCriteria,
        faction,
        charTitles,
        currencyTypes,
        currencyCategory,
        holidays,
        holidayNames,
        holidayDescriptions,
        spellIcon,
      ]
        .map((opened) => `${opened.layout.name}=${opened.fingerprint.slice(0, 8)}`)
        .join(','),
    )
    .digest('hex')
    .slice(0, 24);

  return {
    tables: parseDictDbcTables(
      itemSet,
      spellItemEnchantment,
      achievement,
      achievementCategory,
      achievementCriteria,
      faction,
      charTitles,
      currencyTypes,
      currencyCategory,
      holidays,
      holidayNames,
      holidayDescriptions,
      spellIcon,
    ),
    dbcFingerprint: `DT:${itemSet.fingerprint},misc:${miscFingerprint}`,
    sourceCounts: {
      itemSets: itemSet.table.rowCount,
      itemEnchants: spellItemEnchantment.table.rowCount,
      achievements: achievement.table.rowCount,
      factions: faction.table.rowCount,
      titles: charTitles.table.rowCount,
      currencies: currencyTypes.table.rowCount,
      events: 0,
    },
  };
}

interface RawGameEventRow extends RowDataPacket {
  eventEntry: number;
  occurence: number;
  length: number;
  holiday: number;
  holidayStage: number;
  description: string | null;
  world_event: number;
  announce: number;
}

/** 读取源库 game_event（AC 事件排期，occurence / length 单位为分钟） */
export async function extractGameEvents(worldDb: WorldDbClient): Promise<GameEventRow[]> {
  const rows = await worldDb.query<RawGameEventRow>(
    'SELECT eventEntry, occurence, length, holiday, holidayStage, description, world_event, announce FROM game_event ORDER BY eventEntry ASC',
  );
  return rows.map((row) => ({
    eventEntry: Number(row.eventEntry),
    occurence: Number(row.occurence),
    length: Number(row.length),
    holiday: Number(row.holiday),
    holidayStage: Number(row.holidayStage),
    description: (row.description ?? '').trim(),
    worldEvent: Number(row.world_event),
    announce: Number(row.announce),
  }));
}
