import {
  CU_FLAGS,
  type EntityQuests,
  type ItemQuests,
  type PaginatedResult,
  type QuestCategoryList,
  type QuestDetail,
  type QuestDetailJson,
  type QuestListQuery,
  type QuestObjective,
  type QuestRelatedRef,
  type QuestRef,
  type QuestSeriesRef,
  type QuestSummary,
} from '@acore-wowdb/shared';
import type { QuestRelationType } from '@acore-wowdb/db';

import { AppError } from '../errors/app-error.js';
import {
  parseQuestDetail,
  toQuestSummary,
  type QuestDetailParts,
  type QuestRelationRow,
} from '../repositories/quest.repo.js';
import * as questRepo from '../repositories/quest.repo.js';
import * as zoneRepo from '../repositories/zone.repo.js';
import { getOrSetCached } from './cache.service.js';
import { getItemDetail } from './item.service.js';
import { getNpcDetail } from './npc.service.js';
import { getObjectDetail } from './object.service.js';
import { getZoneDetail } from './zone.service.js';

const SERIES_MAX = 20;
const RELATED_MAX = 100;

type SeriesRequirement = QuestSeriesRef['requirement'];

/**
 * 同一任务经多条关系进入系列时的取强口径：引导 > 须已完成 > 须进行中。
 * BreadcrumbForQuestId 是「可选引导」的显式声明，不能被引导任务自身的 NextQuestId 反推（rewarded）覆盖
 */
const REQUIREMENT_RANK: Readonly<Record<SeriesRequirement, number>> = {
  breadcrumb: 2,
  rewarded: 1,
  active: 0,
};

const ENTITY_ORDER: Readonly<Record<QuestRelatedRef['entityType'], number>> = {
  npc: 0,
  object: 1,
  item: 2,
};

function sortSeries(list: QuestSeriesRef[]): QuestSeriesRef[] {
  return list.sort((a, b) => a.questLevel - b.questLevel || a.id - b.id).slice(0, SERIES_MAX);
}

/**
 * 系列侧栏：prev = 前置（PrevQuestID ± / 引导任务 / 他人 NextQuestID 指向本任务），
 * next = 后续（NextQuestID / RewardNextQuest / 他人 PrevQuestID ± 指向本任务 / 本任务是他人引导任务）。
 * breadcrumb 关系挂在目标任务上（quest_id = 目标，ref_id = 引导任务），故正反两向含义互换。
 */
export function assembleSeries(
  questId: number,
  ownRelations: readonly QuestRelationRow[],
  inverseRelations: readonly (QuestRelationRow & { readonly quest_id: number })[],
  questRefs: ReadonlyMap<number, QuestRef>,
): QuestDetail['series'] {
  const prev = new Map<number, QuestSeriesRef>();
  const next = new Map<number, QuestSeriesRef>();
  const add = (target: Map<number, QuestSeriesRef>, id: number, requirement: SeriesRequirement) => {
    const ref = questRefs.get(id);
    if (!ref || id === questId) return;
    const existing = target.get(id);
    if (existing && REQUIREMENT_RANK[existing.requirement] >= REQUIREMENT_RANK[requirement]) {
      return;
    }
    target.set(id, { ...ref, requirement });
  };

  for (const rel of ownRelations) {
    switch (rel.relation_type) {
      case 'prev_quest':
        add(prev, rel.ref_id, 'rewarded');
        break;
      case 'prev_quest_neg':
        add(prev, rel.ref_id, 'active');
        break;
      case 'breadcrumb':
        add(prev, rel.ref_id, 'breadcrumb');
        break;
      case 'next_quest':
      case 'reward_next_quest':
        add(next, rel.ref_id, 'rewarded');
        break;
      default:
        break;
    }
  }
  for (const rel of inverseRelations) {
    switch (rel.relation_type) {
      case 'next_quest':
        add(prev, rel.quest_id, 'rewarded');
        break;
      case 'prev_quest':
        add(next, rel.quest_id, 'rewarded');
        break;
      case 'prev_quest_neg':
        add(next, rel.quest_id, 'active');
        break;
      case 'breadcrumb':
        add(next, rel.quest_id, 'breadcrumb');
        break;
      default:
        break;
    }
  }
  return { prev: sortSeries([...prev.values()]), next: sortSeries([...next.values()]) };
}

function sortRelatedRefs(list: QuestRelatedRef[]): QuestRelatedRef[] {
  const seen = new Set<string>();
  return list
    .filter((ref) => {
      const key = `${ref.entityType}:${ref.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => ENTITY_ORDER[a.entityType] - ENTITY_ORDER[b.entityType] || a.id - b.id)
    .slice(0, RELATED_MAX);
}

export function assembleQuestDetail(parts: QuestDetailParts): QuestDetail {
  const { row, ownRelations, questRefs, npcRefs, objectRefs, itemRefs } = parts;
  const detail: QuestDetailJson = parseQuestDetail(row);

  const objectives: QuestObjective[] = detail.objectives.map((objective) => {
    const ref =
      objective.type === 'npc'
        ? npcRefs.get(objective.id)
        : objective.type === 'object'
          ? objectRefs.get(objective.id)
          : objective.type === 'item'
            ? itemRefs.get(objective.id)
            : undefined;
    return { ...objective, ref: ref ?? null };
  });

  const withCount = (slots: QuestDetailJson['rewardItems']): QuestDetail['rewardItems'] =>
    slots.flatMap((slot) => {
      const ref = itemRefs.get(slot.itemId);
      return ref ? [{ ...ref, count: slot.count }] : [];
    });

  const collect = (types: readonly QuestRelationType[]): QuestRelatedRef[] => {
    const result: QuestRelatedRef[] = [];
    for (const rel of ownRelations) {
      if (!types.includes(rel.relation_type)) continue;
      const ref = rel.relation_type.endsWith('_npc')
        ? npcRefs.get(rel.ref_id)
        : rel.relation_type.endsWith('_object')
          ? objectRefs.get(rel.ref_id)
          : itemRefs.get(rel.ref_id);
      if (ref) result.push(ref);
    }
    return sortRelatedRefs(result);
  };

  const counterpartId = detail.factionCounterpartId;
  return {
    ...toQuestSummary(row),
    excluded: (row.cu_flags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0,
    serverDisabled: (row.cu_flags & CU_FLAGS.SERVER_DISABLED) !== 0,
    detail,
    objectives,
    rewardItems: withCount(detail.rewardItems),
    choiceItems: withCount(detail.choiceItems),
    series: assembleSeries(row.id, ownRelations, parts.inverseRelations, questRefs),
    counterpart: counterpartId === null ? null : (questRefs.get(counterpartId) ?? null),
    providedBy: collect(['starter_npc', 'starter_object', 'starter_item']),
    providedItem:
      detail.requirements.startItem === null
        ? null
        : (itemRefs.get(detail.requirements.startItem.id) ?? null),
    turnedInBy: collect(['ender_npc', 'ender_object']),
  };
}

export async function listQuests(query: QuestListQuery): Promise<PaginatedResult<QuestSummary>> {
  if (
    query.minQuestLevel !== undefined &&
    query.maxQuestLevel !== undefined &&
    query.minQuestLevel > query.maxQuestLevel
  ) {
    throw AppError.badRequest('minQuestLevel 不能大于 maxQuestLevel');
  }
  // zone_or_sort 非负即区域、负数即分类，两者同时指定恒为空集
  if (query.category !== undefined && query.zoneId !== undefined) {
    throw AppError.badRequest('category 与 zoneId 不能同时指定');
  }
  if (query.zoneId === undefined) {
    return questRepo.listQuests(query, null);
  }
  const zoneId = query.zoneId;
  await getZoneDetail(zoneId);
  const zoneIds = (await getOrSetCached(`zone:${zoneId}:descendants`, () =>
    zoneRepo.findZoneWithDescendantIds(zoneId),
  )) ?? [zoneId];
  return questRepo.listQuests(query, zoneIds);
}

export async function getQuestCategories(): Promise<QuestCategoryList> {
  return (await getOrSetCached('quest:categories', () => questRepo.listQuestCategories())) ?? [];
}

export async function getQuestDetail(id: number): Promise<QuestDetail> {
  const quest = await getOrSetCached(`quest:${id}`, async () => {
    const parts = await questRepo.findQuestDetailParts(id);
    return parts ? assembleQuestDetail(parts) : null;
  });
  if (!quest) {
    throw AppError.notFound(`任务 ${id} 不存在`);
  }
  return quest;
}

export async function getNpcQuests(npcId: number): Promise<EntityQuests> {
  await getNpcDetail(npcId);
  const quests = await getOrSetCached(`npc:${npcId}:quests`, () => questRepo.findNpcQuests(npcId));
  return quests ?? { starts: [], ends: [], objectiveOf: [] };
}

export async function getObjectQuests(objectId: number): Promise<EntityQuests> {
  await getObjectDetail(objectId);
  const quests = await getOrSetCached(`object:${objectId}:quests`, () =>
    questRepo.findObjectQuests(objectId),
  );
  return quests ?? { starts: [], ends: [], objectiveOf: [] };
}

export async function getItemQuests(itemId: number): Promise<ItemQuests> {
  await getItemDetail(itemId);
  const quests = await getOrSetCached(`item:${itemId}:quests`, () =>
    questRepo.findItemQuests(itemId),
  );
  return quests ?? { starts: [], rewardedBy: [], requiredBy: [], providedFor: [] };
}
