import type { JsonValue } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  questDetailJsonSchema,
  type QuestDetailJson,
  type QuestItemRef,
  type QuestNpcRef,
  type QuestObjectRef,
  type QuestRef,
} from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import type {
  QuestDetailParts,
  QuestRelationRow,
  QuestRowWithZone,
} from '../repositories/quest.repo.js';
import { assembleQuestDetail, assembleSeries } from './quest.service.js';

const SELF_ID = 1;

function makeRef(id: number, questLevel = 10): QuestRef {
  return {
    id,
    titleZh: `任务 ${id}`,
    titleEn: `Quest ${id}`,
    questLevel,
    minLevel: 1,
    side: 3,
    isDaily: false,
    isRepeatable: false,
  };
}

function makeNpcRef(id: number): QuestNpcRef {
  return {
    entityType: 'npc',
    id,
    nameZh: `NPC ${id}`,
    nameEn: `NPC ${id}`,
    subNameZh: '',
    minLevel: 1,
    maxLevel: 1,
    rankType: 0,
  };
}

function makeObjectRef(id: number): QuestObjectRef {
  return { entityType: 'object', id, nameZh: `物体 ${id}`, nameEn: `Object ${id}`, objectType: 3 };
}

function makeItemRef(id: number, quality = 2): QuestItemRef {
  return {
    entityType: 'item',
    id,
    nameZh: `物品 ${id}`,
    nameEn: `Item ${id}`,
    quality,
    icon: `inv_${id}`,
  };
}

type InverseRelation = QuestRelationRow & { readonly quest_id: number };

function makeInverse(
  questId: number,
  relationType: QuestRelationRow['relation_type'],
): InverseRelation {
  return { quest_id: questId, relation_type: relationType, ref_id: SELF_ID };
}

function makeRefs(ids: readonly number[], levels: Readonly<Record<number, number>> = {}) {
  return new Map(ids.map((id) => [id, makeRef(id, levels[id] ?? 10)]));
}

describe('assembleSeries', () => {
  it('当本任务带前置 / 进行中前置 / 引导任务且他人 NextQuestID 指向本任务时应合并为 prev 并按等级排序', () => {
    const own: QuestRelationRow[] = [
      { relation_type: 'prev_quest', ref_id: 100 },
      { relation_type: 'prev_quest_neg', ref_id: 101 },
      { relation_type: 'breadcrumb', ref_id: 102 },
      { relation_type: 'ender_npc', ref_id: 555 },
    ];
    const inverse: InverseRelation[] = [
      makeInverse(100, 'next_quest'),
      makeInverse(103, 'next_quest'),
    ];

    const series = assembleSeries(
      SELF_ID,
      own,
      inverse,
      makeRefs([100, 101, 102, 103], { 100: 10, 101: 12, 102: 5, 103: 11 }),
    );

    expect(series.next).toEqual([]);
    expect(series.prev).toEqual([
      { ...makeRef(102, 5), requirement: 'breadcrumb' },
      { ...makeRef(100, 10), requirement: 'rewarded' },
      { ...makeRef(103, 11), requirement: 'rewarded' },
      { ...makeRef(101, 12), requirement: 'active' },
    ]);
  });

  it('当他人 PrevQuestID / PrevQuestID<0 指向本任务或以本任务为引导时应进入 next 并标记口径', () => {
    const own: QuestRelationRow[] = [
      { relation_type: 'next_quest', ref_id: 200 },
      { relation_type: 'reward_next_quest', ref_id: 201 },
    ];
    const inverse: InverseRelation[] = [
      makeInverse(202, 'prev_quest'),
      makeInverse(203, 'prev_quest_neg'),
      makeInverse(204, 'breadcrumb'),
    ];

    const series = assembleSeries(SELF_ID, own, inverse, makeRefs([200, 201, 202, 203, 204]));

    expect(series.prev).toEqual([]);
    expect(series.next).toEqual([
      { ...makeRef(200), requirement: 'rewarded' },
      { ...makeRef(201), requirement: 'rewarded' },
      { ...makeRef(202), requirement: 'rewarded' },
      { ...makeRef(203), requirement: 'active' },
      { ...makeRef(204), requirement: 'breadcrumb' },
    ]);
  });

  it('当同一任务同时以进行中与已完成口径出现时应取「须已完成」', () => {
    const series = assembleSeries(
      SELF_ID,
      [{ relation_type: 'prev_quest_neg', ref_id: 301 }],
      [makeInverse(301, 'next_quest')],
      makeRefs([301]),
    );

    expect(series.prev).toEqual([{ ...makeRef(301), requirement: 'rewarded' }]);
  });

  it('当引导任务自身又以 NextQuestID 指向本任务时应保留「引导」口径', () => {
    const series = assembleSeries(
      SELF_ID,
      [{ relation_type: 'breadcrumb', ref_id: 302 }],
      [makeInverse(302, 'next_quest')],
      makeRefs([302]),
    );

    expect(series.prev).toEqual([{ ...makeRef(302), requirement: 'breadcrumb' }]);
  });

  it('当本任务是他人引导任务时应把对方列入 next 并标记为引导', () => {
    const series = assembleSeries(
      SELF_ID,
      [{ relation_type: 'next_quest', ref_id: 303 }],
      [makeInverse(303, 'breadcrumb')],
      makeRefs([303]),
    );

    expect(series.next).toEqual([{ ...makeRef(303), requirement: 'breadcrumb' }]);
  });

  it('当引用的任务不可见或指向自身时应忽略', () => {
    const series = assembleSeries(
      SELF_ID,
      [
        { relation_type: 'prev_quest', ref_id: 999 },
        { relation_type: 'next_quest', ref_id: SELF_ID },
      ],
      [],
      makeRefs([SELF_ID]),
    );

    expect(series).toEqual({ prev: [], next: [] });
  });

  it('当系列超过 20 条时应截断到 20 条', () => {
    const ids = Array.from({ length: 25 }, (_, i) => 400 + i);
    const series = assembleSeries(
      SELF_ID,
      ids.map((id) => ({ relation_type: 'prev_quest' as const, ref_id: id })),
      [],
      makeRefs(ids),
    );

    expect(series.prev).toHaveLength(20);
    expect(series.prev[0]?.id).toBe(400);
  });
});

function makeRow(overrides: Partial<QuestRowWithZone> = {}): QuestRowWithZone {
  return {
    id: SELF_ID,
    title_zh: '测试任务',
    title_en: 'Test Quest',
    zone_or_sort: 15,
    zone_id: 15,
    quest_level: 10,
    min_level: 5,
    quest_type: 0,
    side: 3,
    quest_flags: 0,
    is_daily: false,
    is_repeatable: false,
    exclusive_group: 0,
    reward_xp: 100,
    reward_money: 0,
    cu_flags: 0,
    detail_json: questDetailJsonSchema.parse({
      method: 1,
      text: { zh: {}, en: {} },
      requirements: {},
      objectives: [],
      repRewards: [],
      itemDrops: [],
      rewardItems: [],
      choiceItems: [],
      poi: [],
      rewards: {
        moneyBase: 0,
        moneyDifficulty: 0,
        moneyAtQuestLevel: 0,
        moneyMin: 0,
        moneyMax: 0,
        moneyMaxLevel: 0,
        displaySpellId: 0,
        spellCastId: 0,
        honorKills: 0,
        honorAddition: 0,
        titleId: 0,
        bonusTalents: 0,
        arenaPoints: 0,
      },
    }) as unknown as JsonValue,
    zone_name_zh: null,
    zone_name_en: null,
    ...overrides,
  };
}

function makeParts(overrides: Partial<QuestDetailParts> = {}): QuestDetailParts {
  return {
    row: makeRow(),
    ownRelations: [],
    inverseRelations: [],
    questRefs: new Map(),
    npcRefs: new Map(),
    objectRefs: new Map(),
    itemRefs: new Map(),
    ...overrides,
  };
}

const BASE_DETAIL_JSON = makeRow().detail_json as unknown as QuestDetailJson;

describe('assembleQuestDetail', () => {
  it('当任务带 npc / 物品 / 击杀玩家目标与奖励物品时应联表补齐名字并丢弃不存在的实体', () => {
    const detailJson: QuestDetailJson = {
      ...BASE_DETAIL_JSON,
      factionCounterpartId: 7,
      requirements: { ...BASE_DETAIL_JSON.requirements, startItem: { id: 2000, count: 1 } },
      objectives: [
        { type: 'npc', id: 100, count: 1, textZh: '杀死', textEn: 'slay' },
        { type: 'object', id: 500, count: 1, textZh: '', textEn: '' },
        { type: 'item', id: 2000, count: 3, textZh: '', textEn: '' },
        { type: 'player', id: 0, count: 1, textZh: '', textEn: '' },
        { type: 'npc', id: 999, count: 1, textZh: '不存在', textEn: 'missing' },
      ],
      rewardItems: [
        { itemId: 2001, count: 1 },
        { itemId: 2002, count: 2 },
      ],
      choiceItems: [{ itemId: 2001, count: 5 }],
    };
    const npc100 = makeNpcRef(100);
    const npc300 = makeNpcRef(300);
    const object500 = makeObjectRef(500);
    const item2000 = makeItemRef(2000);
    const item2001 = makeItemRef(2001, 4);

    const quest = assembleQuestDetail(
      makeParts({
        row: makeRow({
          detail_json: JSON.parse(JSON.stringify(detailJson)) as JsonValue,
          zone_name_zh: '尘泥沼泽',
          zone_name_en: 'Dustwallow Marsh',
        }),
        ownRelations: [
          { relation_type: 'starter_item', ref_id: 2001 },
          // provided_item（开始任务时给予的物品）不是发布者，不应进入 providedBy
          { relation_type: 'provided_item', ref_id: 2001 },
          { relation_type: 'starter_npc', ref_id: 300 },
          { relation_type: 'ender_object', ref_id: 500 },
          { relation_type: 'ender_npc', ref_id: 300 },
          { relation_type: 'prev_quest', ref_id: 7 },
        ],
        questRefs: new Map([[7, makeRef(7)]]),
        npcRefs: new Map([
          [100, npc100],
          [300, npc300],
        ]),
        objectRefs: new Map([[500, object500]]),
        itemRefs: new Map([
          [2000, item2000],
          [2001, item2001],
        ]),
      }),
    );

    expect(quest.objectives.map((objective) => objective.ref?.entityType ?? null)).toEqual([
      'npc',
      'object',
      'item',
      null,
      null,
    ]);
    expect(quest.objectives[0]?.ref).toEqual(npc100);
    expect(quest.rewardItems).toEqual([{ ...item2001, count: 1 }]);
    expect(quest.choiceItems).toEqual([{ ...item2001, count: 5 }]);
    expect(quest.counterpart).toEqual(makeRef(7));
    expect(quest.series.prev).toEqual([{ ...makeRef(7), requirement: 'rewarded' }]);
    expect(quest.providedBy).toEqual([npc300, item2001]);
    expect(quest.providedItem).toEqual(item2000);
    expect(quest.turnedInBy).toEqual([npc300, object500]);
    expect(quest).toMatchObject({
      id: SELF_ID,
      titleZh: '测试任务',
      zoneNameZh: '尘泥沼泽',
      zoneNameEn: 'Dustwallow Marsh',
      isWeekly: false,
      rewardItemCount: 2,
      choiceItemCount: 1,
    });
  });

  it('当任务带每周标志与区域名时应在摘要中推导 isWeekly 并沿用联表区域名', () => {
    const quest = assembleQuestDetail(
      makeParts({
        row: makeRow({
          quest_flags: 0x00008000,
          zone_name_zh: '尘泥沼泽',
          zone_name_en: 'Dustwallow Marsh',
        }),
      }),
    );

    expect(quest.isWeekly).toBe(true);
    expect(quest.isDaily).toBe(false);
    expect(quest.zoneNameZh).toBe('尘泥沼泽');
    expect(quest.zoneNameEn).toBe('Dustwallow Marsh');
    expect(quest.objectives).toEqual([]);
    expect(quest.series).toEqual({ prev: [], next: [] });
    expect(quest.counterpart).toBeNull();
  });

  it('当对立阵营对应任务不可见（不在 questRefs）时 counterpart 应为 null', () => {
    const quest = assembleQuestDetail(
      makeParts({
        row: makeRow({
          detail_json: JSON.parse(
            JSON.stringify({ ...BASE_DETAIL_JSON, factionCounterpartId: 8 }),
          ) as JsonValue,
        }),
      }),
    );

    expect(quest.detail.factionCounterpartId).toBe(8);
    expect(quest.counterpart).toBeNull();
  });

  it('当任务带 EXCLUDE_FOR_LISTVIEW 时 excluded 应为 true', () => {
    const quest = assembleQuestDetail(
      makeParts({ row: makeRow({ cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW }) }),
    );

    expect(quest.excluded).toBe(true);
    expect(assembleQuestDetail(makeParts()).excluded).toBe(false);
  });
});
