import type {
  ItemSourcesTable,
  QuestRelationType,
  QuestRelationsTable,
  QuestsTable,
  SearchIndexTable,
} from '@acore-wowdb/db';
import {
  CU_FLAGS,
  QUEST_EXCLUDE_FLAGS,
  QUEST_FLAGS,
  QUEST_SPECIAL_FLAGS,
  RACE_MASK_ALLIANCE,
  RACE_MASK_HORDE,
  itemSourceExtraSchema,
  questDetailJsonSchema,
  type DungeonFloorBounds,
  type QuestSide,
  type WorldMapBounds,
} from '@acore-wowdb/shared';

import type { LiveZoneNode } from '../extractors/live.extractor.js';
import type {
  QuestExtractionResult,
  QuestPoiPointRow,
  QuestPoiRow,
  QuestRelationRow,
} from '../extractors/quest.extractor.js';
import {
  MAX_PLAYER_LEVEL,
  computeQuestMoneyMaxLevel,
  computeQuestXpAtQuestLevel,
  resolveQuestMoney,
  resolveQuestRepReward,
} from '../parsers/quest-rewards.js';

export type QuestRecord = QuestsTable;
export type QuestRelationRecord = Omit<QuestRelationsTable, 'id'>;
export type QuestSearchIndexRecord = SearchIndexTable;
export type QuestItemSourceRecord = Omit<ItemSourcesTable, 'id'>;

const TITLE_MAX = 255;
const SUB_TEXT_MAX = 255;
const POI_POINT_MAX = 32;
/** AllowableRaces 的「不限」取值（int unsigned 的 -1） */
const NO_RACE_LIMIT_MASK = 0xffffffff;

export interface QuestBuildContext {
  /** 线上 wowdb_zones（含 parent_zone_id），用于把区域排序上溯到根区域 */
  readonly liveZones: ReadonlyMap<number, LiveZoneNode>;
  readonly liveItemIds: ReadonlySet<number>;
  readonly liveCreatureIds: ReadonlySet<number>;
  readonly liveObjectIds: ReadonlySet<number>;
  /** 核心 disables 表（sourceType 1）的任务：服务器拒绝接取，按运营禁用处理 */
  readonly disabledQuestIds: ReadonlySet<number>;
}

export interface QuestBuildSkipped {
  readonly missingCreatureRefs: number;
  readonly missingObjectRefs: number;
  readonly missingItemRefs: number;
  readonly missingQuestRefs: number;
}

export interface BuildQuestRecordsResult {
  readonly records: QuestRecord[];
  readonly relations: QuestRelationRecord[];
  readonly searchIndex: QuestSearchIndexRecord[];
  /** 任务奖励物品 → wowdb_item_sources（source_type = quest）；排除项不写 */
  readonly itemSourceRows: QuestItemSourceRecord[];
  /** 引用了线上不存在实体而被丢弃的关系行数 */
  readonly skipped: QuestBuildSkipped;
}

/** 1 联盟 / 2 部落 / 3 双方：0 与全掩码不限；否则按联盟 / 部落种族位求交，两边都有即双方 */
export function resolveQuestSide(allowableRaces: number): QuestSide {
  if (allowableRaces === 0 || allowableRaces === NO_RACE_LIMIT_MASK) return 3;
  const alliance = (allowableRaces & RACE_MASK_ALLIANCE) !== 0;
  const horde = (allowableRaces & RACE_MASK_HORDE) !== 0;
  if (alliance !== horde) return alliance ? 1 : 2;
  return 3;
}

/** 沿 parent_zone_id 上溯到根区域；不在区域表（分类排序 / 未知 ID）返回 null */
export function resolveRootZoneId(
  zoneId: number,
  liveZones: ReadonlyMap<number, LiveZoneNode>,
): number | null {
  let node = liveZones.get(zoneId);
  if (!node) return null;
  const seen = new Set<number>([node.id]);
  while (node.parentZoneId !== null) {
    const parent = liveZones.get(node.parentZoneId);
    if (!parent || seen.has(parent.id)) break;
    node = parent;
    seen.add(parent.id);
  }
  return node.id;
}

interface PoiPoint {
  readonly x: number;
  readonly y: number;
}

/** quest_poi 已按 (QuestID, id) 升序、点已按 (QuestID, Idx1, Idx2) 升序：点按该任务内 POI 的 0 基序号对齐 */
interface PoiTarget {
  readonly zoneId: number;
  readonly bounds: WorldMapBounds | DungeonFloorBounds;
}

interface PoiProjectionIndex {
  /** WorldMapArea 行 ID → 该区域行（室外 POI） */
  readonly byWmaId: ReadonlyMap<number, PoiTarget>;
  /** MapID → 实例根区域与楼层包围盒（实例 POI） */
  readonly byMapId: ReadonlyMap<
    number,
    { readonly zoneId: number; readonly floors: readonly DungeonFloorBounds[] }
  >;
}

function buildPoiProjectionIndex(liveZones: ReadonlyMap<number, LiveZoneNode>): PoiProjectionIndex {
  const byWmaId = new Map<number, PoiTarget>();
  const byMapId = new Map<number, { zoneId: number; floors: readonly DungeonFloorBounds[] }>();
  for (const zone of liveZones.values()) {
    if (zone.bounds) {
      for (const wmaId of zone.worldMapAreaIds) {
        if (!byWmaId.has(wmaId)) byWmaId.set(wmaId, { zoneId: zone.id, bounds: zone.bounds });
      }
    }
    if (zone.floorBounds.length > 0 && zone.mapId > 0) {
      const existing = byMapId.get(zone.mapId);
      // 同 MapID 只认一个区域：根区域优先，避免子区域覆盖顶层区域
      if (
        !existing ||
        (zone.parentZoneId === null && liveZones.get(existing.zoneId)?.parentZoneId !== null)
      ) {
        byMapId.set(zone.mapId, {
          zoneId: resolveRootZoneId(zone.id, liveZones) ?? zone.id,
          floors: zone.floorBounds,
        });
      }
    }
  }
  return { byWmaId, byMapId };
}

function resolvePoiTarget(
  row: Pick<QuestPoiRow, 'mapId' | 'worldMapAreaId' | 'floor'>,
  index: PoiProjectionIndex,
): PoiTarget | null {
  const instance = index.byMapId.get(row.mapId);
  if (instance) {
    let bounds: DungeonFloorBounds | undefined;
    if (row.floor > 0) bounds = instance.floors.find((entry) => entry.floor === row.floor);
    if (!bounds && instance.floors.length === 1) bounds = instance.floors[0];
    if (!bounds && row.floor <= 0 && instance.floors.length > 1) {
      bounds = {
        floor: 1,
        yMin: Math.min(...instance.floors.map((entry) => entry.yMin)),
        yMax: Math.max(...instance.floors.map((entry) => entry.yMax)),
        xMin: Math.min(...instance.floors.map((entry) => entry.xMin)),
        xMax: Math.max(...instance.floors.map((entry) => entry.xMax)),
      };
    }
    if (bounds) return { zoneId: instance.zoneId, bounds };
  }
  return index.byWmaId.get(row.worldMapAreaId) ?? null;
}

function projectPoiPoint(
  bounds: WorldMapBounds | DungeonFloorBounds | null,
  x: number,
  y: number,
): { areaX: number | null; areaY: number | null } {
  if (!bounds || bounds.yMax === bounds.yMin || bounds.xMax === bounds.xMin) {
    return { areaX: null, areaY: null };
  }
  const clamp = (value: number): number => Math.min(100, Math.max(0, value));
  return {
    areaX: clamp(Number((((bounds.yMax - y) / (bounds.yMax - bounds.yMin)) * 100).toFixed(3))),
    areaY: clamp(Number((((bounds.xMax - x) / (bounds.xMax - bounds.xMin)) * 100).toFixed(3))),
  };
}

function groupPoi(
  poi: readonly QuestPoiRow[],
  poiPoints: readonly QuestPoiPointRow[],
): ReadonlyMap<
  number,
  readonly { readonly row: QuestPoiRow; readonly points: readonly PoiPoint[] }[]
> {
  const pointsByQuest = new Map<number, Map<number, PoiPoint[]>>();
  for (const point of poiPoints) {
    let byIndex = pointsByQuest.get(point.questId);
    if (!byIndex) {
      byIndex = new Map<number, PoiPoint[]>();
      pointsByQuest.set(point.questId, byIndex);
    }
    const list = byIndex.get(point.poiIndex);
    if (list) list.push({ x: point.x, y: point.y });
    else byIndex.set(point.poiIndex, [{ x: point.x, y: point.y }]);
  }

  const result = new Map<number, { row: QuestPoiRow; points: readonly PoiPoint[] }[]>();
  const counters = new Map<number, number>();
  for (const row of poi) {
    const index = counters.get(row.questId) ?? 0;
    counters.set(row.questId, index + 1);
    const list = result.get(row.questId);
    const entry = { row, points: pointsByQuest.get(row.questId)?.get(index) ?? [] };
    if (list) list.push(entry);
    else result.set(row.questId, [entry]);
  }
  return result;
}

/**
 * 组装 wowdb_quests / wowdb_quest_relations / wowdb_search_index(quest) / wowdb_item_sources(quest)：
 * 等级、阵营、可见性、奖励口径（XP / 金钱 / 声望）、detail_json 与关系全部来自 quest_template ⋈ addon ⋈ locale；
 * 关系与来源只保留线上已有实体（守卫要求外键命中）。纯函数：零数据库 / 零文件 I/O。
 */
export function buildQuestRecords(
  extraction: QuestExtractionResult,
  ctx: QuestBuildContext,
): BuildQuestRecordsResult {
  const records: QuestRecord[] = [];
  const relations: QuestRelationRecord[] = [];
  const searchIndex: QuestSearchIndexRecord[] = [];
  const itemSourceRows: QuestItemSourceRecord[] = [];
  const skipped: { -readonly [K in keyof QuestBuildSkipped]: QuestBuildSkipped[K] } = {
    missingCreatureRefs: 0,
    missingObjectRefs: 0,
    missingItemRefs: 0,
    missingQuestRefs: 0,
  };

  const templateIds = new Set(extraction.templates.map((row) => row.id));

  const counterpartById = new Map<number, number>();
  for (const change of extraction.factionChanges) {
    counterpartById.set(change.allianceId, change.hordeId);
    counterpartById.set(change.hordeId, change.allianceId);
  }

  const poiByQuest = groupPoi(extraction.poi, extraction.poiPoints);
  const poiProjection = buildPoiProjectionIndex(ctx.liveZones);

  const relationKeys = new Set<string>();
  /** quest_id 不在本轮模板内（--limit 裁剪掉的附属行）直接忽略；ref 不在线上则计入 skipped */
  const addRelation = (
    questId: number,
    type: QuestRelationType,
    refId: number,
    refExists: boolean,
    missingKey: keyof QuestBuildSkipped,
  ): void => {
    if (!templateIds.has(questId)) return;
    if (!refExists) {
      skipped[missingKey] += 1;
      return;
    }
    const key = `${questId}:${type}:${refId}`;
    if (relationKeys.has(key)) return;
    relationKeys.add(key);
    relations.push({ quest_id: questId, relation_type: type, ref_id: refId });
  };
  const questExists = (refId: number): boolean => templateIds.has(refId);

  for (const row of extraction.templates) {
    const addon = extraction.addons.get(row.id);
    const locale = extraction.locales.get(row.id);
    const texts = extraction.texts.get(row.id);

    const titleEn = row.titleEn.slice(0, TITLE_MAX);
    const titleZh = (locale?.titleZh || titleEn || `任务 #${row.id}`).slice(0, TITLE_MAX);

    // 动态等级（-1）按 0 存并由 levelDynamic 标记；超出玩家上限的（82 级团队任务）归到 80
    const levelDynamic = row.questLevel === -1;
    const questLevel = levelDynamic ? 0 : Math.min(MAX_PLAYER_LEVEL, Math.max(0, row.questLevel));

    // 奖励一律按原始等级计算：82 / 255 级查不到 QuestXP 与金钱表行 → 0 / 回落，与 AC 一致
    const rewardXp = computeQuestXpAtQuestLevel(
      row.questLevel,
      row.xpDifficulty,
      extraction.xpTable,
    );
    const money = resolveQuestMoney(
      row.rewardMoney,
      row.moneyDifficulty,
      row.questLevel,
      extraction.moneyTable,
    );
    const moneyMaxLevel =
      (row.flags & QUEST_FLAGS.NO_MONEY_FROM_XP) !== 0
        ? 0
        : computeQuestMoneyMaxLevel(row.questLevel, row.xpDifficulty, extraction.xpTable);

    const sortId = row.questSortId;
    const sortZone = sortId > 0 ? ctx.liveZones.get(sortId) : undefined;
    const zoneId = sortId > 0 ? resolveRootZoneId(sortId, ctx.liveZones) : null;
    const sortNameZh = sortId < 0 ? (extraction.sortNameZh.get(-sortId) ?? '') : '';
    const typeNameZh = extraction.typeNameZh.get(row.questInfoId) ?? '';

    // TRACKING / UNAVAILABLE 与 MinLevel > 80（经典时期停用、玩家永远达不到）都不进列表；
    // 运营禁用的任务同样排除且额外打 SERVER_DISABLED 供详情页标注（禁用任务的奖励不算获取来源）
    const serverDisabled = ctx.disabledQuestIds.has(row.id);
    const excluded =
      (row.flags & QUEST_EXCLUDE_FLAGS) !== 0 || row.minLevel > MAX_PLAYER_LEVEL || serverDisabled;
    const cuFlags =
      (excluded ? CU_FLAGS.EXCLUDE_FOR_LISTVIEW : 0) |
      (serverDisabled ? CU_FLAGS.SERVER_DISABLED : 0);

    const objectives = [
      ...row.objectives.map((objective) => ({
        type: objective.id > 0 ? ('npc' as const) : ('object' as const),
        id: Math.abs(objective.id),
        count: objective.count,
        textZh: locale?.objectiveTextZh[objective.objectiveIndex] ?? '',
        textEn: objective.textEn,
      })),
      ...row.requiredItems.map((required) => ({
        type: 'item' as const,
        id: required.itemId,
        count: required.count,
        textZh: '',
        textEn: '',
      })),
      ...(row.requiredPlayerKills > 0
        ? [
            {
              type: 'player' as const,
              id: 0,
              count: row.requiredPlayerKills,
              textZh: '',
              textEn: '',
            },
          ]
        : []),
    ];

    const poi = (poiByQuest.get(row.id) ?? []).map(({ row: poiRow, points }) => {
      const target = resolvePoiTarget(poiRow, poiProjection);
      return {
        objectiveIndex: poiRow.objectiveIndex,
        mapId: poiRow.mapId,
        worldMapAreaId: poiRow.worldMapAreaId,
        floor: poiRow.floor,
        priority: poiRow.priority,
        zoneId: target?.zoneId ?? null,
        points: points.slice(0, POI_POINT_MAX).map((point) => ({
          x: point.x,
          y: point.y,
          ...projectPoiPoint(target?.bounds ?? null, point.x, point.y),
        })),
      };
    });

    const detail = questDetailJsonSchema.parse({
      method: row.questType,
      levelDynamic,
      questFlags: row.flags >>> 0,
      specialFlags: addon?.specialFlags ?? 0,
      rewardNextQuest: row.rewardNextQuest,
      poiContinent: row.poiContinent,
      poiX: row.poiX,
      poiY: row.poiY,
      factionCounterpartId: counterpartById.get(row.id) ?? null,
      sortNameZh,
      sortNameEn: '',
      typeNameZh,
      typeNameEn: '',
      text: {
        zh: {
          objectives: locale?.objectivesZh || row.objectivesEn,
          details: locale?.detailsZh || row.detailsEn,
          offerReward: texts?.offerRewardTextZh || texts?.offerRewardTextEn || '',
          requestItems: texts?.requestItemsTextZh || texts?.requestItemsTextEn || '',
          completed: locale?.completedTextZh || row.completedEn,
          areaDescription: locale?.endTextZh || row.areaDescriptionEn,
        },
        en: {
          objectives: row.objectivesEn,
          details: row.detailsEn,
          offerReward: texts?.offerRewardTextEn ?? '',
          requestItems: texts?.requestItemsTextEn ?? '',
          completed: row.completedEn,
          areaDescription: row.areaDescriptionEn,
        },
      },
      objectives,
      requirements: {
        maxLevel: addon?.maxLevel ?? 0,
        allowableClasses: addon?.allowableClasses ?? 0,
        allowableRaces: row.allowableRaces >>> 0,
        requiredSkillId: addon?.requiredSkillId ?? 0,
        requiredSkillPoints: addon?.requiredSkillPoints ?? 0,
        requiredMinRepFaction: addon?.requiredMinRepFaction ?? 0,
        requiredMinRepValue: addon?.requiredMinRepValue ?? 0,
        requiredMaxRepFaction: addon?.requiredMaxRepFaction ?? 0,
        requiredMaxRepValue: addon?.requiredMaxRepValue ?? 0,
        requiredPlayerKills: row.requiredPlayerKills,
        timeAllowedSec: row.timeAllowedSec,
        suggestedPlayers: row.suggestedPlayers,
        sourceSpellId: addon?.sourceSpellId ?? 0,
        startItem:
          row.startItemId > 0
            ? { id: row.startItemId, count: addon?.providedItemCount ?? 0 }
            : null,
        requiredMoney: row.rewardMoney < 0 ? -row.rewardMoney : 0,
        repObjectives: [
          row.requiredRepFaction1 > 0
            ? { factionId: row.requiredRepFaction1, value: row.requiredRepValue1 }
            : null,
          row.requiredRepFaction2 > 0
            ? { factionId: row.requiredRepFaction2, value: row.requiredRepValue2 }
            : null,
        ].filter((entry): entry is { factionId: number; value: number } => entry !== null),
      },
      rewards: {
        moneyBase: row.rewardMoney,
        moneyDifficulty: row.moneyDifficulty,
        moneyAtQuestLevel: money.moneyAtQuestLevel,
        moneyMin: money.moneyMin,
        moneyMax: money.moneyMax,
        moneyMaxLevel,
        displaySpellId: row.displaySpellId,
        spellCastId: row.spellCastId,
        honorKills: row.honorKills,
        honorAddition: row.honorAddition,
        titleId: row.titleId,
        bonusTalents: row.bonusTalents,
        arenaPoints: row.arenaPoints,
      },
      repRewards: row.repRewards.map((rep) => ({
        factionId: rep.factionId,
        factionNameZh: extraction.factionNameZh.get(rep.factionId) ?? '',
        value: resolveQuestRepReward(rep.valueId, rep.override, extraction.factionRewardTable),
        valueId: rep.valueId,
        override: rep.override,
      })),
      itemDrops: row.itemDrops,
      rewardItems: row.rewardItems,
      choiceItems: row.choiceItems,
      poi,
    });

    const specialFlags = addon?.specialFlags ?? 0;
    const record: QuestRecord = {
      id: row.id,
      title_zh: titleZh,
      title_en: titleEn,
      zone_or_sort: sortId,
      zone_id: zoneId,
      quest_level: questLevel,
      min_level: row.minLevel,
      quest_type: row.questInfoId,
      side: resolveQuestSide(row.allowableRaces),
      quest_flags: row.flags >>> 0,
      is_daily: (row.flags & QUEST_FLAGS.DAILY) !== 0 ? 1 : 0,
      is_repeatable: (specialFlags & QUEST_SPECIAL_FLAGS.REPEATABLE) !== 0 ? 1 : 0,
      exclusive_group: addon?.exclusiveGroup ?? 0,
      reward_xp: rewardXp,
      reward_money: money.moneyAtQuestLevel,
      cu_flags: cuFlags,
      detail_json: detail,
    };
    records.push(record);

    for (const objective of row.objectives) {
      const isNpc = objective.id > 0;
      const refId = Math.abs(objective.id);
      addRelation(
        row.id,
        isNpc ? 'objective_npc' : 'objective_object',
        refId,
        isNpc ? ctx.liveCreatureIds.has(refId) : ctx.liveObjectIds.has(refId),
        isNpc ? 'missingCreatureRefs' : 'missingObjectRefs',
      );
    }
    for (const required of row.requiredItems) {
      addRelation(
        row.id,
        'required_item',
        required.itemId,
        ctx.liveItemIds.has(required.itemId),
        'missingItemRefs',
      );
    }
    for (const reward of row.rewardItems) {
      addRelation(
        row.id,
        'reward_item',
        reward.itemId,
        ctx.liveItemIds.has(reward.itemId),
        'missingItemRefs',
      );
    }
    for (const choice of row.choiceItems) {
      addRelation(
        row.id,
        'reward_choice_item',
        choice.itemId,
        ctx.liveItemIds.has(choice.itemId),
        'missingItemRefs',
      );
    }
    if (row.startItemId > 0) {
      addRelation(
        row.id,
        'provided_item',
        row.startItemId,
        ctx.liveItemIds.has(row.startItemId),
        'missingItemRefs',
      );
    }
    if (addon) {
      if (addon.prevQuestId !== 0) {
        addRelation(
          row.id,
          addon.prevQuestId > 0 ? 'prev_quest' : 'prev_quest_neg',
          Math.abs(addon.prevQuestId),
          questExists(Math.abs(addon.prevQuestId)),
          'missingQuestRefs',
        );
      }
      if (addon.nextQuestId !== 0) {
        addRelation(
          row.id,
          'next_quest',
          addon.nextQuestId,
          questExists(addon.nextQuestId),
          'missingQuestRefs',
        );
      }
      // 面包屑挂在目标任务上：目标任务的系列侧栏据此列出「引导任务」
      if (addon.breadcrumbForQuestId !== 0) {
        addRelation(
          addon.breadcrumbForQuestId,
          'breadcrumb',
          row.id,
          questExists(addon.breadcrumbForQuestId),
          'missingQuestRefs',
        );
      }
    }
    if (row.rewardNextQuest !== 0) {
      addRelation(
        row.id,
        'reward_next_quest',
        row.rewardNextQuest,
        questExists(row.rewardNextQuest),
        'missingQuestRefs',
      );
    }

    // 排除项不产出物品来源与检索权重：任务奖励若来自不可接任务，物品页不该把它算作获取途径
    if (!excluded) {
      const extraJson = itemSourceExtraSchema.parse({
        refNameZh: titleZh,
        refNameEn: titleEn,
        refLevel: questLevel,
      });
      const sourcedItems = new Set<number>();
      for (const reward of [...row.rewardItems, ...row.choiceItems]) {
        if (sourcedItems.has(reward.itemId) || !ctx.liveItemIds.has(reward.itemId)) continue;
        sourcedItems.add(reward.itemId);
        itemSourceRows.push({
          item_id: reward.itemId,
          source_type: 'quest',
          ref_type: 'quest',
          ref_id: row.id,
          difficulty_tag: '',
          zone_id: zoneId,
          drop_chance: null,
          extra_json: extraJson,
        });
      }
    }

    // 搜索排序实用度分：有区域归属、已中文化的常规任务排前；排除项置 0
    searchIndex.push({
      entity_type: 'quest',
      entity_id: row.id,
      name_zh: titleZh,
      name_en: titleEn,
      sub_text_zh: (sortZone?.nameZh || sortNameZh || typeNameZh).slice(0, SUB_TEXT_MAX),
      icon: '',
      quality: -1,
      item_level: questLevel,
      req_level: row.minLevel,
      cu_flags: cuFlags,
      popularity: excluded
        ? 0
        : 60 +
          (levelDynamic ? MAX_PLAYER_LEVEL : questLevel) +
          (titleZh !== titleEn ? 20 : 0) +
          (zoneId !== null ? 20 : 0),
    });
  }

  const addEntityRelations = (
    rows: readonly QuestRelationRow[],
    type: QuestRelationType,
    liveIds: ReadonlySet<number>,
    missingKey: keyof QuestBuildSkipped,
  ): void => {
    for (const relation of rows) {
      addRelation(relation.questId, type, relation.refId, liveIds.has(relation.refId), missingKey);
    }
  };
  addEntityRelations(
    extraction.npcStarters,
    'starter_npc',
    ctx.liveCreatureIds,
    'missingCreatureRefs',
  );
  addEntityRelations(extraction.npcEnders, 'ender_npc', ctx.liveCreatureIds, 'missingCreatureRefs');
  addEntityRelations(
    extraction.objectStarters,
    'starter_object',
    ctx.liveObjectIds,
    'missingObjectRefs',
  );
  addEntityRelations(
    extraction.objectEnders,
    'ender_object',
    ctx.liveObjectIds,
    'missingObjectRefs',
  );
  addEntityRelations(extraction.itemStarters, 'starter_item', ctx.liveItemIds, 'missingItemRefs');

  // 互斥组按原值（正负为不同组）两两互指，服务端按 quest_id 一次索引即可取出同组任务
  const membersByGroup = new Map<number, number[]>();
  for (const row of extraction.templates) {
    const group = extraction.addons.get(row.id)?.exclusiveGroup ?? 0;
    if (group === 0) continue;
    const members = membersByGroup.get(group);
    if (members) members.push(row.id);
    else membersByGroup.set(group, [row.id]);
  }
  for (const members of membersByGroup.values()) {
    for (const a of members) {
      for (const b of members) {
        if (a !== b) addRelation(a, 'exclusive_group', b, true, 'missingQuestRefs');
      }
    }
  }

  records.sort((a, b) => a.id - b.id);
  relations.sort(
    (a, b) =>
      a.quest_id - b.quest_id ||
      a.relation_type.localeCompare(b.relation_type) ||
      a.ref_id - b.ref_id,
  );
  searchIndex.sort((a, b) => a.entity_id - b.entity_id);
  itemSourceRows.sort((a, b) => a.item_id - b.item_id || a.ref_id - b.ref_id);
  return { records, relations, searchIndex, itemSourceRows, skipped };
}
