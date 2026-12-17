import type { JsonValue, QuestRelationType, QuestsTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  QUEST_FLAGS,
  questDetailJsonSchema,
  questRewardItemJsonSchema,
  type EntityQuests,
  type ItemQuests,
  type PaginatedResult,
  type QuestCategoryList,
  type QuestDetailJson,
  type QuestItemRef,
  type QuestListQuery,
  type QuestNpcRef,
  type QuestObjectRef,
  type QuestRef,
  type QuestSide,
  type QuestSort,
  type QuestSummary,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';
import { z } from 'zod';

import { getDb } from '../db/kysely.js';
import { escapeLike, parseJsonColumn } from './item.repo.js';

/** 列表行需要的 detail_json 子集：分类名 / 类型名与奖励件数（避免为每行解析完整 POI） */
const listLabelsSchema = questDetailJsonSchema.pick({
  sortNameZh: true,
  typeNameZh: true,
  rewardItems: true,
  choiceItems: true,
});
type ListLabels = z.infer<typeof listLabelsSchema>;

const rewardSlotListSchema = z.array(questRewardItemJsonSchema);
type RewardSlotList = z.infer<typeof rewardSlotListSchema>;

const visibleQuest = sql<boolean>`(quest.cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`;

type QuestSortColumn = 'quest.id' | 'quest.quest_level' | 'quest.title_zh';

const SORT_COLUMNS: Record<QuestSort, { column: QuestSortColumn; direction: 'asc' | 'desc' }> = {
  id: { column: 'quest.id', direction: 'asc' },
  '-id': { column: 'quest.id', direction: 'desc' },
  level: { column: 'quest.quest_level', direction: 'asc' },
  '-level': { column: 'quest.quest_level', direction: 'desc' },
  name: { column: 'quest.title_zh', direction: 'asc' },
  '-name': { column: 'quest.title_zh', direction: 'desc' },
};

/** 区域名取任务实际所在区域（zone_or_sort，比根区域更具体）；分类排序的负值不会命中区域表 */
function questWithZone() {
  return getDb()
    .selectFrom('wowdb_quests as quest')
    .leftJoin('wowdb_zones as zone', 'zone.id', 'quest.zone_or_sort');
}

function withZoneNames() {
  return questWithZone()
    .selectAll('quest')
    .select(['zone.name_zh as zone_name_zh', 'zone.name_en as zone_name_en']);
}

export type QuestRowWithZone = Selectable<QuestsTable> & {
  readonly zone_name_zh: string | null;
  readonly zone_name_en: string | null;
};

export function toQuestSide(side: number): QuestSide {
  return side === 1 || side === 2 ? side : 3;
}

export function toQuestRef(row: Selectable<QuestsTable>): QuestRef {
  return {
    id: row.id,
    titleZh: row.title_zh,
    titleEn: row.title_en,
    questLevel: row.quest_level,
    minLevel: row.min_level,
    side: toQuestSide(row.side),
    isDaily: row.is_daily === 1,
    isRepeatable: row.is_repeatable === 1,
  };
}

export function toQuestSummary(row: QuestRowWithZone): QuestSummary {
  const labels: ListLabels = listLabelsSchema.parse(parseJsonColumn(row.detail_json));
  return {
    ...toQuestRef(row),
    isWeekly: (row.quest_flags & QUEST_FLAGS.WEEKLY) !== 0,
    zoneOrSort: row.zone_or_sort,
    zoneId: row.zone_id,
    zoneNameZh: row.zone_name_zh ?? '',
    zoneNameEn: row.zone_name_en ?? '',
    sortNameZh: labels.sortNameZh,
    questType: row.quest_type,
    typeNameZh: labels.typeNameZh,
    exclusiveGroup: row.exclusive_group,
    rewardXp: row.reward_xp,
    rewardMoney: row.reward_money,
    rewardItemCount: labels.rewardItems.length,
    choiceItemCount: labels.choiceItems.length,
  };
}

export function parseQuestDetail(row: Selectable<QuestsTable>): QuestDetailJson {
  return questDetailJsonSchema.parse(parseJsonColumn(row.detail_json));
}

export async function listQuests(
  query: QuestListQuery,
  zoneIds: readonly number[] | null,
): Promise<PaginatedResult<QuestSummary>> {
  // Kysely 的 select() 是追加语义：base 不带列，计数与数据查询各自补列
  let base = questWithZone().where(visibleQuest);

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [
        eb('quest.title_zh', 'like', likePattern),
        eb('quest.title_en', 'like', likePattern),
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('quest.id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.category !== undefined) base = base.where('quest.zone_or_sort', '=', -query.category);
  if (zoneIds !== null) base = base.where('quest.zone_or_sort', 'in', [...zoneIds]);
  if (query.side !== undefined) base = base.where('quest.side', '=', query.side);
  if (query.type !== undefined) base = base.where('quest.quest_type', '=', query.type);
  if (query.typeName && query.typeName.length > 0) {
    const likePattern = `%${escapeLike(query.typeName)}%`;
    base = base.where(
      sql<boolean>`(JSON_UNQUOTE(JSON_EXTRACT(quest.detail_json, '$.typeNameZh')) LIKE ${likePattern} OR JSON_UNQUOTE(JSON_EXTRACT(quest.detail_json, '$.typeNameEn')) LIKE ${likePattern})`,
    );
  }
  if (query.starterNpcId !== undefined) {
    const starterNpcId = query.starterNpcId;
    base = base.where((eb) =>
      eb.exists(
        eb
          .selectFrom('wowdb_quest_relations as rel')
          .select(sql<number>`1`.as('hit'))
          .whereRef('rel.quest_id', '=', 'quest.id')
          .where('rel.relation_type', '=', 'starter_npc')
          .where('rel.ref_id', '=', starterNpcId),
      ),
    );
  }
  if (query.rewardItemId !== undefined) {
    const rewardItemId = query.rewardItemId;
    base = base.where((eb) =>
      eb.exists(
        eb
          .selectFrom('wowdb_quest_relations as rel')
          .select(sql<number>`1`.as('hit'))
          .whereRef('rel.quest_id', '=', 'quest.id')
          .where('rel.relation_type', 'in', ['reward_item', 'reward_choice_item'])
          .where('rel.ref_id', '=', rewardItemId),
      ),
    );
  }
  if (query.minQuestLevel !== undefined) {
    base = base.where('quest.quest_level', '>=', query.minQuestLevel);
  }
  if (query.maxQuestLevel !== undefined) {
    base = base.where('quest.quest_level', '<=', query.maxQuestLevel);
  }

  const sortSpec = SORT_COLUMNS[query.sort];
  const offset = (query.page - 1) * query.pageSize;

  const dataQuery = base
    .selectAll('quest')
    .select(['zone.name_zh as zone_name_zh', 'zone.name_en as zone_name_en'])
    .orderBy(sortSpec.column, sortSpec.direction);
  const orderedQuery =
    sortSpec.column === 'quest.id' ? dataQuery : dataQuery.orderBy('quest.id', 'asc');

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    orderedQuery.limit(query.pageSize).offset(offset).execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toQuestSummary),
  };
}

/** QuestSort 分类（zone_or_sort < 0 取负）：按任务数降序；分类名存于 detail_json，同组内恒等故取 MAX */
export async function listQuestCategories(): Promise<QuestCategoryList> {
  const rows = await getDb()
    .selectFrom('wowdb_quests as quest')
    .select((eb) => [
      sql<number>`-quest.zone_or_sort`.as('id'),
      eb.fn.countAll<number>().as('quest_count'),
      sql<string | null>`MAX(JSON_UNQUOTE(JSON_EXTRACT(quest.detail_json, '$.sortNameZh')))`.as(
        'name_zh',
      ),
      sql<string | null>`MAX(JSON_UNQUOTE(JSON_EXTRACT(quest.detail_json, '$.sortNameEn')))`.as(
        'name_en',
      ),
    ])
    .where('quest.zone_or_sort', '<', 0)
    .where(visibleQuest)
    .groupBy('quest.zone_or_sort')
    .orderBy('quest_count', 'desc')
    .orderBy('quest.zone_or_sort', 'desc')
    .execute();
  return rows.map((row) => ({
    id: Number(row.id),
    nameZh: row.name_zh ?? '',
    nameEn: row.name_en ?? '',
    questCount: Number(row.quest_count),
  }));
}

export interface QuestRelationRow {
  readonly relation_type: QuestRelationType;
  readonly ref_id: number;
}

/** 详情组装所需的全部原始件：主行 + 本任务的关系 + 指向本任务的关系 + 联表补齐的实体引用 */
export interface QuestDetailParts {
  readonly row: QuestRowWithZone;
  readonly ownRelations: readonly QuestRelationRow[];
  /** 其他任务指向本任务的关系（quest_id = 对方，ref_id = 本任务），用于系列反推 */
  readonly inverseRelations: readonly (QuestRelationRow & { readonly quest_id: number })[];
  readonly questRefs: ReadonlyMap<number, QuestRef>;
  readonly npcRefs: ReadonlyMap<number, QuestNpcRef>;
  readonly objectRefs: ReadonlyMap<number, QuestObjectRef>;
  readonly itemRefs: ReadonlyMap<number, QuestItemRef>;
}

const SERIES_INVERSE_TYPES: readonly QuestRelationType[] = [
  'next_quest',
  'prev_quest',
  'prev_quest_neg',
  'breadcrumb',
];
const QUEST_REF_RELATIONS: readonly QuestRelationType[] = [
  'prev_quest',
  'prev_quest_neg',
  'next_quest',
  'reward_next_quest',
  'breadcrumb',
];

function findRelationsOf(questId: number) {
  return getDb()
    .selectFrom('wowdb_quest_relations')
    .select(['relation_type', 'ref_id'])
    .where('quest_id', '=', questId)
    .execute();
}

function findRelationsPointingTo(types: readonly QuestRelationType[], refId: number) {
  return getDb()
    .selectFrom('wowdb_quest_relations')
    .select(['quest_id', 'relation_type', 'ref_id'])
    .where('relation_type', 'in', [...types])
    .where('ref_id', '=', refId)
    .execute();
}

/** 系列侧栏只列可接任务：排除项（TRACKING / UNAVAILABLE）不出现 */
async function findVisibleQuestRefsByIds(ids: readonly number[]): Promise<Map<number, QuestRef>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_quests')
    .selectAll()
    .where('id', 'in', [...ids])
    .where(sql<boolean>`(cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`)
    .execute();
  return new Map(rows.map((row) => [row.id, toQuestRef(row)]));
}

function uniquePositive(values: readonly (number | null | undefined)[]): number[] {
  return [
    ...new Set(
      values.filter((value): value is number => value !== null && value !== undefined && value > 0),
    ),
  ];
}

export async function findQuestDetailParts(questId: number): Promise<QuestDetailParts | null> {
  const row = await withZoneNames().where('quest.id', '=', questId).executeTakeFirst();
  if (!row) return null;

  const [ownRelations, inverseRelations] = await Promise.all([
    findRelationsOf(questId),
    findRelationsPointingTo(SERIES_INVERSE_TYPES, questId),
  ]);
  const detail = parseQuestDetail(row);

  const relationIds = (types: readonly QuestRelationType[]): number[] =>
    uniquePositive(
      ownRelations.filter((rel) => types.includes(rel.relation_type)).map((rel) => rel.ref_id),
    );
  const objectiveIds = (type: QuestDetailJson['objectives'][number]['type']): number[] =>
    uniquePositive(
      detail.objectives
        .filter((objective) => objective.type === type)
        .map((objective) => objective.id),
    );

  const questIds = uniquePositive([
    ...relationIds(QUEST_REF_RELATIONS),
    ...inverseRelations.map((rel) => rel.quest_id),
    detail.factionCounterpartId,
  ]);
  const npcIds = uniquePositive([
    ...objectiveIds('npc'),
    ...relationIds(['starter_npc', 'ender_npc']),
  ]);
  const objectIds = uniquePositive([
    ...objectiveIds('object'),
    ...relationIds(['starter_object', 'ender_object']),
  ]);
  const itemIds = uniquePositive([
    ...objectiveIds('item'),
    ...relationIds(['starter_item']),
    detail.requirements.startItem?.id,
    ...detail.rewardItems.map((reward) => reward.itemId),
    ...detail.choiceItems.map((choice) => choice.itemId),
  ]);

  const [questRefs, npcRefs, objectRefs, itemRefs] = await Promise.all([
    findVisibleQuestRefsByIds(questIds),
    findNpcRefs(npcIds),
    findObjectRefs(objectIds),
    findItemRefs(itemIds),
  ]);

  return { row, ownRelations, inverseRelations, questRefs, npcRefs, objectRefs, itemRefs };
}

export async function findNpcRefs(ids: readonly number[]): Promise<Map<number, QuestNpcRef>> {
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
        entityType: 'npc',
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

export async function findObjectRefs(ids: readonly number[]): Promise<Map<number, QuestObjectRef>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_objects')
    .select(['id', 'name_zh', 'name_en', 'object_type'])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(
    rows.map((row) => [
      row.id,
      {
        entityType: 'object',
        id: row.id,
        nameZh: row.name_zh,
        nameEn: row.name_en,
        objectType: row.object_type,
      },
    ]),
  );
}

export async function findItemRefs(ids: readonly number[]): Promise<Map<number, QuestItemRef>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_items')
    .select(['id', 'name_zh', 'name_en', 'quality', 'icon'])
    .where('id', 'in', [...ids])
    .execute();
  return new Map(
    rows.map((row) => [
      row.id,
      {
        entityType: 'item',
        id: row.id,
        nameZh: row.name_zh,
        nameEn: row.name_en,
        quality: row.quality,
        icon: row.icon,
      },
    ]),
  );
}

type RelatedQuestRow = Selectable<QuestsTable> & { readonly relation_type: QuestRelationType };

/** 按「指向该实体的关系」反查任务（NPC / 物体的发布、交付、目标；物品的开始 / 奖励 / 上交 / 提供），只含可接任务 */
async function findQuestsByRelation(
  types: readonly QuestRelationType[],
  refId: number,
): Promise<(QuestRef & { readonly relationType: QuestRelationType })[]> {
  const rows = await getDb()
    .selectFrom('wowdb_quest_relations as rel')
    .innerJoin('wowdb_quests as quest', 'quest.id', 'rel.quest_id')
    .selectAll('quest')
    .select(['rel.relation_type as relation_type'])
    .where('rel.relation_type', 'in', [...types])
    .where('rel.ref_id', '=', refId)
    .where(visibleQuest)
    .orderBy('rel.relation_type', 'asc')
    .orderBy('quest.quest_level', 'asc')
    .orderBy('quest.id', 'asc')
    .execute();
  return rows.map((row: RelatedQuestRow) => ({
    ...toQuestRef(row),
    relationType: row.relation_type,
  }));
}

const RELATED_LIST_MAX = 100;

function groupEntityQuests(
  rows: readonly (QuestRef & { readonly relationType: QuestRelationType })[],
  [starter, ender, objective]: readonly [QuestRelationType, QuestRelationType, QuestRelationType],
): EntityQuests {
  const result: EntityQuests = { starts: [], ends: [], objectiveOf: [] };
  for (const { relationType, ...ref } of rows) {
    if (relationType === starter) result.starts.push(ref);
    else if (relationType === ender) result.ends.push(ref);
    else if (relationType === objective) result.objectiveOf.push(ref);
  }
  return {
    starts: result.starts.slice(0, RELATED_LIST_MAX),
    ends: result.ends.slice(0, RELATED_LIST_MAX),
    objectiveOf: result.objectiveOf.slice(0, RELATED_LIST_MAX),
  };
}

export async function findNpcQuests(npcId: number): Promise<EntityQuests> {
  return groupEntityQuests(
    await findQuestsByRelation(['starter_npc', 'ender_npc', 'objective_npc'], npcId),
    ['starter_npc', 'ender_npc', 'objective_npc'],
  );
}

export async function findObjectQuests(objectId: number): Promise<EntityQuests> {
  return groupEntityQuests(
    await findQuestsByRelation(['starter_object', 'ender_object', 'objective_object'], objectId),
    ['starter_object', 'ender_object', 'objective_object'],
  );
}

function parseRewardSlotList(raw: unknown): RewardSlotList {
  const parsed: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
  return Array.isArray(parsed) ? rewardSlotListSchema.parse(parsed) : [];
}

/** 每个任务发放该物品的数量：固定奖励优先于可选奖励；JSON_EXTRACT 只取两个槽位数组，不拉完整 detail_json */
async function findRewardCounts(
  questIds: readonly number[],
  itemId: number,
): Promise<Map<number, number>> {
  if (questIds.length === 0) return new Map();
  const rows = await getDb()
    .selectFrom('wowdb_quests')
    .select([
      'id',
      sql<JsonValue>`JSON_EXTRACT(detail_json, '$.rewardItems')`.as('reward_items'),
      sql<JsonValue>`JSON_EXTRACT(detail_json, '$.choiceItems')`.as('choice_items'),
    ])
    .where('id', 'in', [...questIds])
    .execute();
  const result = new Map<number, number>();
  for (const row of rows) {
    const fixed = parseRewardSlotList(row.reward_items).find((slot) => slot.itemId === itemId);
    if (fixed) {
      result.set(row.id, fixed.count);
      continue;
    }
    const choice = parseRewardSlotList(row.choice_items).find((slot) => slot.itemId === itemId);
    if (choice) result.set(row.id, choice.count);
  }
  return result;
}

export async function findItemQuests(itemId: number): Promise<ItemQuests> {
  const rows = await findQuestsByRelation(
    ['starter_item', 'reward_item', 'reward_choice_item', 'required_item', 'provided_item'],
    itemId,
  );
  const counts = await findRewardCounts(
    rows
      .filter(
        (row) => row.relationType === 'reward_item' || row.relationType === 'reward_choice_item',
      )
      .map((row) => row.id),
    itemId,
  );
  const result: ItemQuests = { starts: [], rewardedBy: [], requiredBy: [], providedFor: [] };
  for (const { relationType, ...ref } of rows) {
    switch (relationType) {
      case 'starter_item':
        result.starts.push(ref);
        break;
      case 'reward_item':
      case 'reward_choice_item': {
        const count = counts.get(ref.id);
        // 槽位缺失说明关系与 detail_json 不一致，不展示为奖励
        if (count === undefined) break;
        result.rewardedBy.push({ ...ref, choice: relationType === 'reward_choice_item', count });
        break;
      }
      case 'required_item':
        result.requiredBy.push(ref);
        break;
      case 'provided_item':
        result.providedFor.push(ref);
        break;
      default:
        break;
    }
  }
  return {
    starts: result.starts.slice(0, RELATED_LIST_MAX),
    rewardedBy: result.rewardedBy.slice(0, RELATED_LIST_MAX),
    requiredBy: result.requiredBy.slice(0, RELATED_LIST_MAX),
    providedFor: result.providedFor.slice(0, RELATED_LIST_MAX),
  };
}
