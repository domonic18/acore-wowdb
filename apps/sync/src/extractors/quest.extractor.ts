import type { RowDataPacket } from 'mysql2/promise';

import type {
  QuestFactionRewardTable,
  QuestMoneyTable,
  QuestXpTable,
} from '../parsers/quest-rewards.js';
import type { DbcSource, OpenedDbc } from './dbc/dbc-source.js';
import {
  FACTION_FIELDS,
  FACTION_LAYOUT,
  QUEST_FACTION_REWARD_FIELDS,
  QUEST_FACTION_REWARD_LAYOUT,
  QUEST_INFO_FIELDS,
  QUEST_INFO_LAYOUT,
  QUEST_SORT_FIELDS,
  QUEST_SORT_LAYOUT,
  QUEST_XP_FIELDS,
  QUEST_XP_LAYOUT,
} from './dbc/layouts.js';
import type { WorldDbClient } from './world-db.js';

/** QuestXP / QuestFactionReward / quest_money_reward 均为 10 档 */
const DIFFICULTY_SLOTS = 10;
/** quest_template 的固定槽位数 */
const NPC_OR_GO_SLOTS = 4;
const REQUIRED_ITEM_SLOTS = 6;
const REWARD_ITEM_SLOTS = 4;
const CHOICE_ITEM_SLOTS = 6;
const REP_SLOTS = 5;
const ITEM_DROP_SLOTS = 4;

export interface QuestObjectiveSource {
  /** RequiredNpcOrGo 槽位（0 基），对应 ObjectiveText 与 ItemDrop 的下标 */
  readonly objectiveIndex: number;
  /** RequiredNpcOrGo：正数 creature_template.entry，负数 gameobject_template.entry（取相反数），0 为空槽 */
  readonly id: number;
  readonly count: number;
  /** ObjectiveText1-4（enUS 原文）；zhCN 在 locale 行 */
  readonly textEn: string;
}

export interface QuestTemplateRow {
  readonly id: number;
  readonly questType: number;
  /** -1 随玩家等级；0 为追踪类任务 */
  readonly questLevel: number;
  readonly minLevel: number;
  /** ≥ 0 为 AreaTable ID，< 0 为 QuestSort 分类（取相反数），0 无归属 */
  readonly questSortId: number;
  readonly questInfoId: number;
  readonly suggestedPlayers: number;
  readonly requiredRepFaction1: number;
  readonly requiredRepFaction2: number;
  readonly requiredRepValue1: number;
  readonly requiredRepValue2: number;
  readonly rewardNextQuest: number;
  readonly xpDifficulty: number;
  readonly rewardMoney: number;
  readonly moneyDifficulty: number;
  readonly displaySpellId: number;
  readonly spellCastId: number;
  readonly honorAddition: number;
  readonly honorKills: number;
  readonly startItemId: number;
  readonly flags: number;
  readonly requiredPlayerKills: number;
  readonly rewardItems: readonly { readonly itemId: number; readonly count: number }[];
  /** ItemDrop1-4：供 npc / object 目标掉落，objectiveIndex 对应 RequiredNpcOrGo 槽位 */
  readonly itemDrops: readonly {
    readonly itemId: number;
    readonly count: number;
    readonly objectiveIndex: number;
  }[];
  readonly choiceItems: readonly { readonly itemId: number; readonly count: number }[];
  readonly poiContinent: number;
  readonly poiX: number;
  readonly poiY: number;
  readonly titleId: number;
  readonly bonusTalents: number;
  readonly arenaPoints: number;
  readonly repRewards: readonly {
    readonly factionId: number;
    readonly valueId: number;
    readonly override: number;
  }[];
  readonly timeAllowedSec: number;
  readonly allowableRaces: number;
  /** 基础表文本即 enUS 原文 */
  readonly titleEn: string;
  readonly objectivesEn: string;
  readonly detailsEn: string;
  readonly areaDescriptionEn: string;
  readonly completedEn: string;
  readonly objectives: readonly QuestObjectiveSource[];
  readonly requiredItems: readonly { readonly itemId: number; readonly count: number }[];
}

export interface QuestAddonRow {
  readonly maxLevel: number;
  readonly allowableClasses: number;
  readonly sourceSpellId: number;
  /** > 0 须已完成，< 0 须进行中（取相反数） */
  readonly prevQuestId: number;
  readonly nextQuestId: number;
  /** 正负均为独立的互斥组（AC 以原值为键） */
  readonly exclusiveGroup: number;
  readonly breadcrumbForQuestId: number;
  readonly rewardMailTemplateId: number;
  readonly rewardMailDelay: number;
  readonly requiredSkillId: number;
  readonly requiredSkillPoints: number;
  readonly requiredMinRepFaction: number;
  readonly requiredMaxRepFaction: number;
  readonly requiredMinRepValue: number;
  readonly requiredMaxRepValue: number;
  readonly providedItemCount: number;
  readonly specialFlags: number;
}

export interface QuestLocaleEntry {
  readonly titleZh: string;
  readonly detailsZh: string;
  readonly objectivesZh: string;
  readonly endTextZh: string;
  readonly completedTextZh: string;
  readonly objectiveTextZh: readonly string[];
}

/** quest_offer_reward / quest_request_items：任务详情页「奖励 / 进行 / 完成」文本 */
export interface QuestTextEntry {
  readonly offerRewardTextEn: string;
  readonly requestItemsTextEn: string;
  readonly offerRewardTextZh: string;
  readonly requestItemsTextZh: string;
}

export interface QuestPoiRow {
  readonly questId: number;
  readonly id: number;
  readonly objectiveIndex: number;
  readonly mapId: number;
  readonly worldMapAreaId: number;
  readonly floor: number;
  readonly priority: number;
  readonly flags: number;
}

export interface QuestPoiPointRow {
  readonly questId: number;
  /** 所属 POI 在该任务内的序号（quest_poi 按 id 升序的 0 基下标） */
  readonly poiIndex: number;
  readonly order: number;
  readonly x: number;
  readonly y: number;
}

export interface QuestRelationRow {
  readonly refId: number;
  readonly questId: number;
}

export interface QuestFactionChangeRow {
  readonly allianceId: number;
  readonly hordeId: number;
}

export interface QuestExtractionResult {
  readonly templates: readonly QuestTemplateRow[];
  readonly addons: ReadonlyMap<number, QuestAddonRow>;
  readonly locales: ReadonlyMap<number, QuestLocaleEntry>;
  readonly texts: ReadonlyMap<number, QuestTextEntry>;
  readonly poi: readonly QuestPoiRow[];
  readonly poiPoints: readonly QuestPoiPointRow[];
  readonly npcStarters: readonly QuestRelationRow[];
  readonly npcEnders: readonly QuestRelationRow[];
  readonly objectStarters: readonly QuestRelationRow[];
  readonly objectEnders: readonly QuestRelationRow[];
  /** item_template.startquest：使用物品接任务 */
  readonly itemStarters: readonly QuestRelationRow[];
  /** player_factionchange_quests：联盟 / 部落镜像任务 */
  readonly factionChanges: readonly QuestFactionChangeRow[];
  readonly xpTable: QuestXpTable;
  readonly moneyTable: QuestMoneyTable;
  readonly factionRewardTable: QuestFactionRewardTable;
  /** QuestSort.dbc：分类 ID → zhCN 名 */
  readonly sortNameZh: ReadonlyMap<number, string>;
  /** QuestInfo.dbc：类型 ID → zhCN 名 */
  readonly typeNameZh: ReadonlyMap<number, string>;
  /** Faction.dbc：阵营 ID → zhCN 名（声望奖励展示） */
  readonly factionNameZh: ReadonlyMap<number, string>;
  readonly dbcFingerprint: string;
  readonly sourceAnchor: string;
  readonly totalSourceCount: number;
}

export interface ExtractQuestsOptions {
  /** 抽样条数（按 ID 升序取前 N 条），仅用于本地验证；省略为全量 */
  readonly limit?: number;
}

interface RawQuestTemplateSqlRow extends RowDataPacket {
  ID: number;
  QuestType: number;
  QuestLevel: number;
  MinLevel: number;
  QuestSortID: number;
  QuestInfoID: number;
  SuggestedGroupNum: number;
  RequiredFactionId1: number;
  RequiredFactionId2: number;
  RequiredFactionValue1: number;
  RequiredFactionValue2: number;
  RewardNextQuest: number;
  RewardXPDifficulty: number;
  RewardMoney: number;
  RewardMoneyDifficulty: number;
  RewardDisplaySpell: number;
  RewardSpell: number;
  RewardHonor: number;
  RewardKillHonor: number;
  StartItem: number;
  Flags: number;
  RequiredPlayerKills: number;
  RewardItem1: number;
  RewardItem2: number;
  RewardItem3: number;
  RewardItem4: number;
  RewardAmount1: number;
  RewardAmount2: number;
  RewardAmount3: number;
  RewardAmount4: number;
  ItemDrop1: number;
  ItemDrop2: number;
  ItemDrop3: number;
  ItemDrop4: number;
  ItemDropQuantity1: number;
  ItemDropQuantity2: number;
  ItemDropQuantity3: number;
  ItemDropQuantity4: number;
  RewardChoiceItemID1: number;
  RewardChoiceItemID2: number;
  RewardChoiceItemID3: number;
  RewardChoiceItemID4: number;
  RewardChoiceItemID5: number;
  RewardChoiceItemID6: number;
  RewardChoiceItemQuantity1: number;
  RewardChoiceItemQuantity2: number;
  RewardChoiceItemQuantity3: number;
  RewardChoiceItemQuantity4: number;
  RewardChoiceItemQuantity5: number;
  RewardChoiceItemQuantity6: number;
  POIContinent: number;
  POIx: number;
  POIy: number;
  RewardTitle: number;
  RewardTalents: number;
  RewardArenaPoints: number;
  RewardFactionID1: number;
  RewardFactionID2: number;
  RewardFactionID3: number;
  RewardFactionID4: number;
  RewardFactionID5: number;
  RewardFactionValue1: number;
  RewardFactionValue2: number;
  RewardFactionValue3: number;
  RewardFactionValue4: number;
  RewardFactionValue5: number;
  RewardFactionOverride1: number;
  RewardFactionOverride2: number;
  RewardFactionOverride3: number;
  RewardFactionOverride4: number;
  RewardFactionOverride5: number;
  TimeAllowed: number;
  AllowableRaces: number;
  LogTitle: string;
  LogDescription: string | null;
  QuestDescription: string | null;
  AreaDescription: string | null;
  QuestCompletionLog: string | null;
  RequiredNpcOrGo1: number;
  RequiredNpcOrGo2: number;
  RequiredNpcOrGo3: number;
  RequiredNpcOrGo4: number;
  RequiredNpcOrGoCount1: number;
  RequiredNpcOrGoCount2: number;
  RequiredNpcOrGoCount3: number;
  RequiredNpcOrGoCount4: number;
  RequiredItemId1: number;
  RequiredItemId2: number;
  RequiredItemId3: number;
  RequiredItemId4: number;
  RequiredItemId5: number;
  RequiredItemId6: number;
  RequiredItemCount1: number;
  RequiredItemCount2: number;
  RequiredItemCount3: number;
  RequiredItemCount4: number;
  RequiredItemCount5: number;
  RequiredItemCount6: number;
  ObjectiveText1: string | null;
  ObjectiveText2: string | null;
  ObjectiveText3: string | null;
  ObjectiveText4: string | null;
}

const QUEST_TEMPLATE_SELECT = `SELECT ID, QuestType, QuestLevel, MinLevel, QuestSortID, QuestInfoID, SuggestedGroupNum,
  RequiredFactionId1, RequiredFactionId2, RequiredFactionValue1, RequiredFactionValue2, RewardNextQuest,
  RewardXPDifficulty, RewardMoney, RewardMoneyDifficulty, RewardDisplaySpell, RewardSpell, RewardHonor, RewardKillHonor,
  StartItem, Flags, RequiredPlayerKills,
  RewardItem1, RewardItem2, RewardItem3, RewardItem4, RewardAmount1, RewardAmount2, RewardAmount3, RewardAmount4,
  ItemDrop1, ItemDrop2, ItemDrop3, ItemDrop4, ItemDropQuantity1, ItemDropQuantity2, ItemDropQuantity3, ItemDropQuantity4,
  RewardChoiceItemID1, RewardChoiceItemID2, RewardChoiceItemID3, RewardChoiceItemID4, RewardChoiceItemID5, RewardChoiceItemID6,
  RewardChoiceItemQuantity1, RewardChoiceItemQuantity2, RewardChoiceItemQuantity3, RewardChoiceItemQuantity4,
  RewardChoiceItemQuantity5, RewardChoiceItemQuantity6,
  POIContinent, POIx, POIy, RewardTitle, RewardTalents, RewardArenaPoints,
  RewardFactionID1, RewardFactionID2, RewardFactionID3, RewardFactionID4, RewardFactionID5,
  RewardFactionValue1, RewardFactionValue2, RewardFactionValue3, RewardFactionValue4, RewardFactionValue5,
  RewardFactionOverride1, RewardFactionOverride2, RewardFactionOverride3, RewardFactionOverride4, RewardFactionOverride5,
  TimeAllowed, AllowableRaces, LogTitle, LogDescription, QuestDescription, AreaDescription, QuestCompletionLog,
  RequiredNpcOrGo1, RequiredNpcOrGo2, RequiredNpcOrGo3, RequiredNpcOrGo4,
  RequiredNpcOrGoCount1, RequiredNpcOrGoCount2, RequiredNpcOrGoCount3, RequiredNpcOrGoCount4,
  RequiredItemId1, RequiredItemId2, RequiredItemId3, RequiredItemId4, RequiredItemId5, RequiredItemId6,
  RequiredItemCount1, RequiredItemCount2, RequiredItemCount3, RequiredItemCount4, RequiredItemCount5, RequiredItemCount6,
  ObjectiveText1, ObjectiveText2, ObjectiveText3, ObjectiveText4
  FROM quest_template`;

const QUEST_ADDON_SELECT = `SELECT ID, MaxLevel, AllowableClasses, SourceSpellID, PrevQuestID, NextQuestID, ExclusiveGroup,
  BreadcrumbForQuestId, RewardMailTemplateID, RewardMailDelay, RequiredSkillID, RequiredSkillPoints,
  RequiredMinRepFaction, RequiredMaxRepFaction, RequiredMinRepValue, RequiredMaxRepValue, ProvidedItemCount, SpecialFlags
  FROM quest_template_addon`;

function idCountSlots(
  row: Record<string, unknown>,
  idPrefix: string,
  countPrefix: string,
  count: number,
): { readonly itemId: number; readonly count: number }[] {
  const result: { itemId: number; count: number }[] = [];
  for (let i = 1; i <= count; i++) {
    const itemId = Number(row[`${idPrefix}${i}`] ?? 0);
    if (itemId <= 0) continue;
    result.push({ itemId, count: Number(row[`${countPrefix}${i}`] ?? 0) });
  }
  return result;
}

function text(row: Record<string, unknown>, column: string): string {
  const value = row[column];
  return typeof value === 'string' ? value.trim() : '';
}

function toTemplateRow(row: RawQuestTemplateSqlRow): QuestTemplateRow {
  const record = row as unknown as Record<string, unknown>;
  const objectives: QuestObjectiveSource[] = [];
  for (let i = 1; i <= NPC_OR_GO_SLOTS; i++) {
    const id = Number(record[`RequiredNpcOrGo${i}`] ?? 0);
    if (id === 0) continue;
    objectives.push({
      objectiveIndex: i - 1,
      id,
      count: Number(record[`RequiredNpcOrGoCount${i}`] ?? 0),
      textEn: text(record, `ObjectiveText${i}`),
    });
  }

  const itemDrops: { itemId: number; count: number; objectiveIndex: number }[] = [];
  for (let i = 1; i <= ITEM_DROP_SLOTS; i++) {
    const itemId = Number(record[`ItemDrop${i}`] ?? 0);
    if (itemId <= 0) continue;
    itemDrops.push({
      itemId,
      count: Number(record[`ItemDropQuantity${i}`] ?? 0),
      objectiveIndex: i - 1,
    });
  }

  const repRewards: { factionId: number; valueId: number; override: number }[] = [];
  for (let i = 1; i <= REP_SLOTS; i++) {
    const factionId = Number(record[`RewardFactionID${i}`] ?? 0);
    if (factionId === 0) continue;
    repRewards.push({
      factionId,
      valueId: Number(record[`RewardFactionValue${i}`] ?? 0),
      override: Number(record[`RewardFactionOverride${i}`] ?? 0),
    });
  }

  return {
    id: Number(row.ID),
    questType: Number(row.QuestType),
    questLevel: Number(row.QuestLevel),
    minLevel: Number(row.MinLevel),
    questSortId: Number(row.QuestSortID),
    questInfoId: Number(row.QuestInfoID),
    suggestedPlayers: Number(row.SuggestedGroupNum),
    requiredRepFaction1: Number(row.RequiredFactionId1),
    requiredRepFaction2: Number(row.RequiredFactionId2),
    requiredRepValue1: Number(row.RequiredFactionValue1),
    requiredRepValue2: Number(row.RequiredFactionValue2),
    rewardNextQuest: Number(row.RewardNextQuest),
    xpDifficulty: Number(row.RewardXPDifficulty),
    rewardMoney: Number(row.RewardMoney),
    moneyDifficulty: Number(row.RewardMoneyDifficulty),
    displaySpellId: Number(row.RewardDisplaySpell),
    spellCastId: Number(row.RewardSpell),
    honorAddition: Number(row.RewardHonor),
    honorKills: Number(row.RewardKillHonor),
    startItemId: Number(row.StartItem),
    flags: Number(row.Flags),
    requiredPlayerKills: Number(row.RequiredPlayerKills),
    rewardItems: idCountSlots(record, 'RewardItem', 'RewardAmount', REWARD_ITEM_SLOTS),
    itemDrops,
    choiceItems: idCountSlots(
      record,
      'RewardChoiceItemID',
      'RewardChoiceItemQuantity',
      CHOICE_ITEM_SLOTS,
    ),
    poiContinent: Number(row.POIContinent),
    poiX: Number(row.POIx),
    poiY: Number(row.POIy),
    titleId: Number(row.RewardTitle),
    bonusTalents: Number(row.RewardTalents),
    arenaPoints: Number(row.RewardArenaPoints),
    repRewards,
    timeAllowedSec: Number(row.TimeAllowed),
    allowableRaces: Number(row.AllowableRaces),
    titleEn: text(record, 'LogTitle'),
    objectivesEn: text(record, 'LogDescription'),
    detailsEn: text(record, 'QuestDescription'),
    areaDescriptionEn: text(record, 'AreaDescription'),
    completedEn: text(record, 'QuestCompletionLog'),
    objectives,
    requiredItems: idCountSlots(record, 'RequiredItemId', 'RequiredItemCount', REQUIRED_ITEM_SLOTS),
  };
}

interface RawQuestLocaleSqlRow extends RowDataPacket {
  ID: number;
  Title: string | null;
  Details: string | null;
  Objectives: string | null;
  EndText: string | null;
  CompletedText: string | null;
  ObjectiveText1: string | null;
  ObjectiveText2: string | null;
  ObjectiveText3: string | null;
  ObjectiveText4: string | null;
}

interface RawQuestAddonSqlRow extends RowDataPacket {
  ID: number;
  MaxLevel: number;
  AllowableClasses: number;
  SourceSpellID: number;
  PrevQuestID: number;
  NextQuestID: number;
  ExclusiveGroup: number;
  BreadcrumbForQuestId: number;
  RewardMailTemplateID: number;
  RewardMailDelay: number;
  RequiredSkillID: number;
  RequiredSkillPoints: number;
  RequiredMinRepFaction: number;
  RequiredMaxRepFaction: number;
  RequiredMinRepValue: number;
  RequiredMaxRepValue: number;
  ProvidedItemCount: number;
  SpecialFlags: number;
}

interface RawQuestPoiSqlRow extends RowDataPacket {
  QuestID: number;
  id: number;
  ObjectiveIndex: number;
  MapID: number;
  WorldMapAreaId: number;
  Floor: number;
  Priority: number;
  Flags: number;
}

interface RawQuestPoiPointSqlRow extends RowDataPacket {
  QuestID: number;
  Idx1: number;
  Idx2: number;
  X: number;
  Y: number;
}

interface RawQuestRelationSqlRow extends RowDataPacket {
  id: number;
  quest: number;
}

interface RawItemStarterSqlRow extends RowDataPacket {
  entry: number;
  startquest: number;
}

interface RawQuestTextSqlRow extends RowDataPacket {
  ID: number;
  RewardText: string | null;
}

interface RawQuestRequestItemsSqlRow extends RowDataPacket {
  ID: number;
  CompletionText: string | null;
}

interface RawQuestTextLocaleSqlRow extends RowDataPacket {
  ID: number;
  RewardText: string | null;
}

interface RawQuestRequestItemsLocaleSqlRow extends RowDataPacket {
  ID: number;
  CompletionText: string | null;
}

interface RawMoneyRewardSqlRow extends RowDataPacket {
  Level: number;
  Money0: number;
  Money1: number;
  Money2: number;
  Money3: number;
  Money4: number;
  Money5: number;
  Money6: number;
  Money7: number;
  Money8: number;
  Money9: number;
}

interface RawFactionChangeSqlRow extends RowDataPacket {
  alliance_id: number;
  horde_id: number;
}

/** 指纹列宽 64，五个文件各取前 8 位十六进制 */
const FINGERPRINT_WIDTH = 8;

function readDifficultyTable(
  opened: OpenedDbc,
  idField: number,
  firstField: number,
  signed: boolean,
): Map<number, readonly number[]> {
  const result = new Map<number, readonly number[]>();
  for (let row = 0; row < opened.table.rowCount; row++) {
    const values: number[] = [];
    for (let slot = 0; slot < DIFFICULTY_SLOTS; slot++) {
      values.push(
        signed
          ? opened.table.int32(row, firstField + slot)
          : opened.table.uint32(row, firstField + slot),
      );
    }
    result.set(opened.table.uint32(row, idField), values);
  }
  return result;
}

function readNames(opened: OpenedDbc, idField: number, nameField: number): Map<number, string> {
  const result = new Map<number, string>();
  for (let row = 0; row < opened.table.rowCount; row++) {
    const name = opened.table.string(row, nameField).trim();
    if (name) result.set(opened.table.uint32(row, idField), name);
  }
  return result;
}

/** 读取 QuestXP / QuestFactionReward / QuestSort / QuestInfo / Faction 五个 DBC 的任务侧查表 */
export async function extractQuestDbcTables(dbcSource: DbcSource): Promise<{
  readonly xpTable: QuestXpTable;
  readonly factionRewardTable: QuestFactionRewardTable;
  readonly sortNameZh: ReadonlyMap<number, string>;
  readonly typeNameZh: ReadonlyMap<number, string>;
  readonly factionNameZh: ReadonlyMap<number, string>;
  readonly dbcFingerprint: string;
}> {
  const [questXp, factionReward, sort, info, faction] = await Promise.all([
    dbcSource.open(QUEST_XP_LAYOUT),
    dbcSource.open(QUEST_FACTION_REWARD_LAYOUT),
    dbcSource.open(QUEST_SORT_LAYOUT),
    dbcSource.open(QUEST_INFO_LAYOUT),
    dbcSource.open(FACTION_LAYOUT),
  ]);

  return {
    xpTable: readDifficultyTable(questXp, QUEST_XP_FIELDS.ID, QUEST_XP_FIELDS.DIFFICULTY_1, true),
    factionRewardTable: readDifficultyTable(
      factionReward,
      QUEST_FACTION_REWARD_FIELDS.ID,
      QUEST_FACTION_REWARD_FIELDS.DIFFICULTY_1,
      true,
    ),
    sortNameZh: readNames(sort, QUEST_SORT_FIELDS.ID, QUEST_SORT_FIELDS.SORT_NAME_ZH_CN),
    typeNameZh: readNames(info, QUEST_INFO_FIELDS.ID, QUEST_INFO_FIELDS.INFO_NAME_ZH_CN),
    factionNameZh: readNames(faction, FACTION_FIELDS.ID, FACTION_FIELDS.NAME_ZH_CN),
    dbcFingerprint: [
      `QX:${questXp.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
      `QF:${factionReward.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
      `QS:${sort.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
      `QI:${info.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
      `FC:${faction.fingerprint.slice(0, FINGERPRINT_WIDTH)}`,
    ].join(','),
  };
}

/**
 * 读取 quest_template ⋈ addon ⋈ zhCN locale + 详情文本 + POI + 接 / 交关系 + item_template.startquest
 * + player_factionchange_quests + quest_money_reward。--limit 时按 ID 升序取前 N 条，附属表按 ID ≤ 最大值联动裁剪。
 */
export async function extractQuests(
  worldDb: WorldDbClient,
  options: ExtractQuestsOptions = {},
): Promise<Omit<QuestExtractionResult, keyof Awaited<ReturnType<typeof extractQuestDbcTables>>>> {
  const anchorRows = await worldDb.query<{ cnt: number; max_entry: number }>(
    'SELECT COUNT(*) AS cnt, COALESCE(MAX(ID), 0) AS max_entry FROM quest_template',
  );
  const totalSourceCount = Number(anchorRows[0]?.cnt ?? 0);
  const sourceAnchor = `quest_template:count=${totalSourceCount},max_entry=${Number(anchorRows[0]?.max_entry ?? 0)}`;

  const rawTemplates = await worldDb.query<RawQuestTemplateSqlRow>(
    options.limit
      ? `${QUEST_TEMPLATE_SELECT} ORDER BY ID ASC LIMIT ?`
      : `${QUEST_TEMPLATE_SELECT} ORDER BY ID ASC`,
    options.limit ? [options.limit] : [],
  );
  const templates = rawTemplates.map(toTemplateRow);
  const maxId = templates.length > 0 ? (templates[templates.length - 1]?.id ?? 0) : 0;

  const scopeSql = options.limit ? 'WHERE ID <= ?' : '';
  const scopeParams = options.limit ? [maxId] : [];
  const relationScopeSql = options.limit ? 'WHERE quest <= ?' : '';
  const relationParams = options.limit ? [maxId] : [];

  const [
    addonRows,
    localeRows,
    offerRows,
    offerLocaleRows,
    requestRows,
    requestLocaleRows,
    poiRows,
    poiPointRows,
    npcStarterRows,
    npcEnderRows,
    goStarterRows,
    goEnderRows,
    itemStarterRows,
    factionChangeRows,
    moneyRows,
  ] = await Promise.all([
    worldDb.query<RawQuestAddonSqlRow>(
      `${QUEST_ADDON_SELECT} ${scopeSql} ORDER BY ID ASC`,
      scopeParams,
    ),
    worldDb.query<RawQuestLocaleSqlRow>(
      `SELECT ID, Title, Details, Objectives, EndText, CompletedText,
           ObjectiveText1, ObjectiveText2, ObjectiveText3, ObjectiveText4
         FROM quest_template_locale WHERE locale = 'zhCN' ${options.limit ? 'AND ID <= ?' : ''}`,
      scopeParams,
    ),
    worldDb.query<RawQuestTextSqlRow>(
      `SELECT ID, RewardText FROM quest_offer_reward ${scopeSql}`,
      scopeParams,
    ),
    worldDb.query<RawQuestTextLocaleSqlRow>(
      `SELECT ID, RewardText FROM quest_offer_reward_locale WHERE locale = 'zhCN' ${options.limit ? 'AND ID <= ?' : ''}`,
      scopeParams,
    ),
    worldDb.query<RawQuestRequestItemsSqlRow>(
      `SELECT ID, CompletionText FROM quest_request_items ${scopeSql}`,
      scopeParams,
    ),
    worldDb.query<RawQuestRequestItemsLocaleSqlRow>(
      `SELECT ID, CompletionText FROM quest_request_items_locale WHERE locale = 'zhCN' ${options.limit ? 'AND ID <= ?' : ''}`,
      scopeParams,
    ),
    worldDb.query<RawQuestPoiSqlRow>(
      `SELECT QuestID, id, ObjectiveIndex, MapID, WorldMapAreaId, Floor, Priority, Flags
         FROM quest_poi ${options.limit ? 'WHERE QuestID <= ?' : ''} ORDER BY QuestID ASC, id ASC`,
      scopeParams,
    ),
    worldDb.query<RawQuestPoiPointSqlRow>(
      `SELECT QuestID, Idx1, Idx2, X, Y FROM quest_poi_points ${options.limit ? 'WHERE QuestID <= ?' : ''} ORDER BY QuestID ASC, Idx1 ASC, Idx2 ASC`,
      scopeParams,
    ),
    worldDb.query<RawQuestRelationSqlRow>(
      `SELECT id, quest FROM creature_queststarter ${relationScopeSql} ORDER BY quest ASC, id ASC`,
      relationParams,
    ),
    worldDb.query<RawQuestRelationSqlRow>(
      `SELECT id, quest FROM creature_questender ${relationScopeSql} ORDER BY quest ASC, id ASC`,
      relationParams,
    ),
    worldDb.query<RawQuestRelationSqlRow>(
      `SELECT id, quest FROM gameobject_queststarter ${relationScopeSql} ORDER BY quest ASC, id ASC`,
      relationParams,
    ),
    worldDb.query<RawQuestRelationSqlRow>(
      `SELECT id, quest FROM gameobject_questender ${relationScopeSql} ORDER BY quest ASC, id ASC`,
      relationParams,
    ),
    worldDb.query<RawItemStarterSqlRow>(
      `SELECT entry, startquest FROM item_template WHERE startquest > 0 ${options.limit ? 'AND startquest <= ?' : ''} ORDER BY startquest ASC, entry ASC`,
      relationParams,
    ),
    worldDb.query<RawFactionChangeSqlRow>(
      'SELECT alliance_id, horde_id FROM player_factionchange_quests',
    ),
    worldDb.query<RawMoneyRewardSqlRow>(
      'SELECT Level, Money0, Money1, Money2, Money3, Money4, Money5, Money6, Money7, Money8, Money9 FROM quest_money_reward',
    ),
  ]);

  const addons = new Map<number, QuestAddonRow>();
  for (const row of addonRows) {
    addons.set(Number(row.ID), {
      maxLevel: Number(row.MaxLevel),
      allowableClasses: Number(row.AllowableClasses),
      sourceSpellId: Number(row.SourceSpellID),
      prevQuestId: Number(row.PrevQuestID),
      nextQuestId: Number(row.NextQuestID),
      exclusiveGroup: Number(row.ExclusiveGroup),
      breadcrumbForQuestId: Number(row.BreadcrumbForQuestId),
      rewardMailTemplateId: Number(row.RewardMailTemplateID),
      rewardMailDelay: Number(row.RewardMailDelay),
      requiredSkillId: Number(row.RequiredSkillID),
      requiredSkillPoints: Number(row.RequiredSkillPoints),
      requiredMinRepFaction: Number(row.RequiredMinRepFaction),
      requiredMaxRepFaction: Number(row.RequiredMaxRepFaction),
      requiredMinRepValue: Number(row.RequiredMinRepValue),
      requiredMaxRepValue: Number(row.RequiredMaxRepValue),
      providedItemCount: Number(row.ProvidedItemCount),
      specialFlags: Number(row.SpecialFlags),
    });
  }

  const locales = new Map<number, QuestLocaleEntry>();
  for (const row of localeRows) {
    locales.set(Number(row.ID), {
      titleZh: (row.Title ?? '').trim(),
      detailsZh: (row.Details ?? '').trim(),
      objectivesZh: (row.Objectives ?? '').trim(),
      endTextZh: (row.EndText ?? '').trim(),
      completedTextZh: (row.CompletedText ?? '').trim(),
      objectiveTextZh: [
        row.ObjectiveText1,
        row.ObjectiveText2,
        row.ObjectiveText3,
        row.ObjectiveText4,
      ].map((value) => (value ?? '').trim()),
    });
  }

  const texts = new Map<number, QuestTextEntry>();
  const offerEn = new Map(offerRows.map((row) => [Number(row.ID), (row.RewardText ?? '').trim()]));
  const offerZh = new Map(
    offerLocaleRows.map((row) => [Number(row.ID), (row.RewardText ?? '').trim()]),
  );
  const requestEn = new Map(
    requestRows.map((row) => [Number(row.ID), (row.CompletionText ?? '').trim()]),
  );
  const requestZh = new Map(
    requestLocaleRows.map((row) => [Number(row.ID), (row.CompletionText ?? '').trim()]),
  );
  const textIds = new Set([
    ...offerEn.keys(),
    ...offerZh.keys(),
    ...requestEn.keys(),
    ...requestZh.keys(),
  ]);
  for (const id of textIds) {
    texts.set(id, {
      offerRewardTextEn: offerEn.get(id) ?? '',
      requestItemsTextEn: requestEn.get(id) ?? '',
      offerRewardTextZh: offerZh.get(id) ?? '',
      requestItemsTextZh: requestZh.get(id) ?? '',
    });
  }

  const poi: QuestPoiRow[] = poiRows.map((row) => ({
    questId: Number(row.QuestID),
    id: Number(row.id),
    objectiveIndex: Number(row.ObjectiveIndex),
    mapId: Number(row.MapID),
    worldMapAreaId: Number(row.WorldMapAreaId),
    floor: Number(row.Floor),
    priority: Number(row.Priority),
    flags: Number(row.Flags),
  }));

  // quest_poi 已按 (QuestID, id) 升序，Idx1 即该任务内 POI 的 0 基序号（由 builder 按序对齐）
  const poiPoints: QuestPoiPointRow[] = poiPointRows.map((row) => ({
    questId: Number(row.QuestID),
    poiIndex: Number(row.Idx1),
    order: Number(row.Idx2),
    x: Number(row.X),
    y: Number(row.Y),
  }));

  const toRelations = (rows: readonly RawQuestRelationSqlRow[]): QuestRelationRow[] =>
    rows.map((row) => ({ refId: Number(row.id), questId: Number(row.quest) }));

  const moneyTable: QuestMoneyTable = new Map(
    moneyRows.map((row) => [
      Number(row.Level),
      Array.from({ length: DIFFICULTY_SLOTS }, (_, i) => Number(row[`Money${i}`] ?? 0)),
    ]),
  );

  return {
    templates,
    addons,
    locales,
    texts,
    poi,
    poiPoints,
    npcStarters: toRelations(npcStarterRows),
    npcEnders: toRelations(npcEnderRows),
    objectStarters: toRelations(goStarterRows),
    objectEnders: toRelations(goEnderRows),
    itemStarters: itemStarterRows.map((row) => ({
      refId: Number(row.entry),
      questId: Number(row.startquest),
    })),
    factionChanges: factionChangeRows.map((row) => ({
      allianceId: Number(row.alliance_id),
      hordeId: Number(row.horde_id),
    })),
    moneyTable,
    sourceAnchor,
    totalSourceCount,
  };
}
