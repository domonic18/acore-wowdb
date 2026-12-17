import { describe, expect, it } from 'vitest';

import {
  itemQuestsSchema,
  questCategoryListSchema,
  questDetailJsonSchema,
  questDetailSchema,
  questListQuerySchema,
  questObjectiveSchema,
  questRefSchema,
  questRelatedRefSchema,
  questSummarySchema,
} from './quest.js';

const SUMMARY = {
  id: 2744,
  titleZh: '永志不忘',
  zoneOrSort: -344,
  zoneId: null,
  zoneNameZh: '',
  zoneNameEn: '',
  sortNameZh: '传说',
  questLevel: 60,
  minLevel: 55,
  questType: 83,
  typeNameZh: '传说',
  side: 3 as const,
  isDaily: false,
  isWeekly: false,
  isRepeatable: false,
  exclusiveGroup: 0,
  rewardXp: 9550,
  rewardMoney: 17400,
  rewardItemCount: 1,
  choiceItemCount: 0,
};

const DETAIL_JSON = {
  method: 1,
  levelDynamic: false,
  questFlags: 0,
  specialFlags: 0,
  rewardNextQuest: 0,
  poiContinent: 0,
  poiX: 0,
  poiY: 0,
  factionCounterpartId: null,
  text: { zh: {}, en: {} },
  objectives: [{ type: 'npc' as const, id: 10398, count: 1 }],
  requirements: {},
  rewards: {
    moneyBase: 17400,
    moneyDifficulty: 0,
    moneyAtQuestLevel: 17400,
    moneyMin: 17400,
    moneyMax: 17400,
    moneyMaxLevel: 0,
    displaySpellId: 0,
    spellCastId: 0,
    honorKills: 0,
    honorAddition: 0,
    titleId: 0,
    bonusTalents: 0,
    arenaPoints: 0,
  },
  repRewards: [{ factionId: 529, value: 350, valueId: 3, override: 0 }],
  itemDrops: [],
  rewardItems: [{ itemId: 22742, count: 1 }],
  choiceItems: [],
  poi: [{ objectiveIndex: 0, mapId: 0, worldMapAreaId: 23, floor: 0, priority: 0, points: [] }],
};

describe('questListQuerySchema', () => {
  it('当入参为空时应套用分页与排序默认值', () => {
    expect(questListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
  });

  it('当筛选值为空串时应视为未传', () => {
    const parsed = questListQuerySchema.parse({ category: '', side: '', type: '' });
    expect(parsed.category).toBeUndefined();
    expect(parsed.side).toBeUndefined();
    expect(parsed.type).toBeUndefined();
  });

  it('当传入 typeName 时应去除首尾空白并拒绝超长值', () => {
    expect(questListQuerySchema.parse({ typeName: ' 地下城 ' }).typeName).toBe('地下城');
    expect(questListQuerySchema.safeParse({ typeName: 'x'.repeat(31) }).success).toBe(false);
  });

  it('当筛选值为合法数字串时应转为整数', () => {
    const parsed = questListQuerySchema.parse({
      category: '344',
      zoneId: '12',
      side: '2',
      minQuestLevel: '10',
      maxQuestLevel: '30',
      type: '81',
      starterNpcId: '1234',
      rewardItemId: '49623',
    });
    expect(parsed).toMatchObject({
      category: 344,
      zoneId: 12,
      side: 2,
      minQuestLevel: 10,
      maxQuestLevel: 30,
      type: 81,
      starterNpcId: 1234,
      rewardItemId: 49623,
    });
  });

  it.each([
    ['side 为 0', { side: 0 }],
    ['side 为 4', { side: 4 }],
    ['category 为 0', { category: 0 }],
    ['starterNpcId 为 0', { starterNpcId: 0 }],
    ['rewardItemId 为 0', { rewardItemId: 0 }],
    ['minQuestLevel 越界', { minQuestLevel: 81 }],
    ['q 超长', { q: 'x'.repeat(51) }],
    ['sort 不在枚举内', { sort: 'quality' }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(questListQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('questSummarySchema', () => {
  it('当只给必填字段时应解析成功并保留布尔与阵营字面量', () => {
    const parsed = questSummarySchema.parse(SUMMARY);
    expect(parsed.titleEn).toBe('');
    expect(parsed.side).toBe(3);
    expect(parsed.isRepeatable).toBe(false);
  });

  it.each([
    ['side 为 0', { ...SUMMARY, side: 0 }],
    ['questLevel 越界', { ...SUMMARY, questLevel: 81 }],
    ['zoneId 为 0（应使用 null）', { ...SUMMARY, zoneId: 0 }],
    ['titleZh 为空', { ...SUMMARY, titleZh: '' }],
    ['rewardItemCount 超过 4', { ...SUMMARY, rewardItemCount: 5 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(questSummarySchema.safeParse(input).success).toBe(false);
  });
});

describe('questDetailJsonSchema', () => {
  it('当文本与需求带默认值字段时应补齐默认值', () => {
    const parsed = questDetailJsonSchema.parse(DETAIL_JSON);
    expect(parsed.text.zh.objectives).toBe('');
    expect(parsed.text.en.details).toBe('');
    expect(parsed.requirements.startItem).toBeNull();
    expect(parsed.requirements.repObjectives).toEqual([]);
    expect(parsed.objectives[0]).toMatchObject({ textZh: '', textEn: '' });
    expect(parsed.repRewards[0]).toMatchObject({ factionNameZh: '', override: 0 });
    expect(parsed.rewardItems).toEqual([{ itemId: 22742, count: 1 }]);
    expect(parsed.choiceItems).toEqual([]);
  });

  it('当 POI 缺投影字段时应补 null 默认值并保留投影点', () => {
    const parsed = questDetailJsonSchema.parse(DETAIL_JSON);
    expect(parsed.poi[0]?.zoneId).toBeNull();
    const projected = questDetailJsonSchema.parse({
      ...DETAIL_JSON,
      poi: [
        {
          ...DETAIL_JSON.poi[0],
          zoneId: 12,
          points: [{ x: 1, y: 2, areaX: 42.5, areaY: 80 }],
        },
      ],
    });
    expect(projected.poi[0]?.points[0]).toEqual({ x: 1, y: 2, areaX: 42.5, areaY: 80 });
    expect(() =>
      questDetailJsonSchema.parse({
        ...DETAIL_JSON,
        poi: [
          {
            ...DETAIL_JSON.poi[0],
            points: [{ x: 1, y: 2, areaX: 100.5, areaY: 0 }],
          },
        ],
      }),
    ).toThrow();
  });

  it.each([
    ['method 越界', { ...DETAIL_JSON, method: 3 }],
    [
      'objectives 超过 11 条',
      { ...DETAIL_JSON, objectives: Array(12).fill(DETAIL_JSON.objectives[0]) },
    ],
    ['目标类型不在枚举内', { ...DETAIL_JSON, objectives: [{ type: 'spell', id: 1, count: 1 }] }],
    ['repRewards 缺少 value', { ...DETAIL_JSON, repRewards: [{ factionId: 529 }] }],
    [
      'choiceItems 超过 6 条',
      { ...DETAIL_JSON, choiceItems: Array(7).fill({ itemId: 1, count: 1 }) },
    ],
    ['rewardItems 缺少 count', { ...DETAIL_JSON, rewardItems: [{ itemId: 22742 }] }],
    [
      'POI 点数超过 32',
      {
        ...DETAIL_JSON,
        poi: [{ ...DETAIL_JSON.poi[0], points: Array(33).fill({ x: 1, y: 2 }) }],
      },
    ],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(questDetailJsonSchema.safeParse(input).success).toBe(false);
  });
});

describe('questRelatedRefSchema / questObjectiveSchema', () => {
  it('当关联实体为 NPC / 物体 / 物品时应按 entityType 区分', () => {
    expect(
      questRelatedRefSchema.parse({
        entityType: 'npc',
        id: 10398,
        nameZh: '巫妖',
        minLevel: 60,
        maxLevel: 60,
        rankType: 1,
      }),
    ).toMatchObject({ entityType: 'npc', subNameZh: '', nameEn: '' });
    expect(
      questRelatedRefSchema.parse({
        entityType: 'object',
        id: 1731,
        nameZh: '铜矿',
        objectType: 3,
      }),
    ).toMatchObject({ entityType: 'object' });
    expect(
      questRelatedRefSchema.parse({
        entityType: 'item',
        id: 22589,
        nameZh: '影之哀伤',
        quality: 5,
      }),
    ).toMatchObject({ entityType: 'item', icon: '' });
  });

  it('当目标为击杀玩家时 ref 应允许为 null', () => {
    expect(
      questObjectiveSchema.parse({ type: 'player', id: 0, count: 1, ref: null }).ref,
    ).toBeNull();
  });

  it.each([
    ['NPC 缺少等级', { entityType: 'npc', id: 1, nameZh: 'x' }],
    ['物品品质越界', { entityType: 'item', id: 1, nameZh: 'x', quality: 8 }],
    ['entityType 未知', { entityType: 'zone', id: 1, nameZh: 'x' }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(questRelatedRefSchema.safeParse(input).success).toBe(false);
  });
});

describe('questDetailSchema', () => {
  const DETAIL = {
    ...SUMMARY,
    detail: DETAIL_JSON,
    objectives: [{ type: 'npc', id: 10398, count: 1, ref: null }],
    rewardItems: [
      { entityType: 'item', id: 22742, nameZh: '影之哀伤', quality: 5, icon: '', count: 1 },
    ],
    choiceItems: [],
    series: {
      prev: [
        {
          ...questRefSchema.parse({
            id: 2743,
            titleZh: '圣光之愿',
            questLevel: 60,
            minLevel: 55,
            side: 3,
            isDaily: false,
            isRepeatable: false,
          }),
          requirement: 'rewarded',
        },
      ],
      next: [],
    },
    counterpart: null,
    excluded: false,
    serverDisabled: false,
    providedBy: [],
    providedItem: null,
    turnedInBy: [],
  };

  it('当详情含系列 / 奖励 / 关联实体时应解析成功', () => {
    const parsed = questDetailSchema.parse(DETAIL);
    expect(parsed.series.prev[0]).toMatchObject({ id: 2743, requirement: 'rewarded' });
    expect(parsed.rewardItems[0]).toMatchObject({ count: 1, quality: 5 });
    expect(parsed.counterpart).toBeNull();
    expect(parsed.providedItem).toBeNull();
  });

  it('当详情带任务提供物品时应解析出 providedItem', () => {
    const parsed = questDetailSchema.parse({
      ...DETAIL,
      providedItem: {
        entityType: 'item',
        id: 8001,
        nameZh: '闪金镇告示',
        nameEn: 'Fargingham Notice',
        quality: 0,
        icon: 'inv_8001',
      },
    });
    expect(parsed.providedItem).toMatchObject({ entityType: 'item', id: 8001, quality: 0 });
  });

  it('当系列含引导任务与进行中前置时应保留各自 requirement 标记', () => {
    const parsed = questDetailSchema.parse({
      ...DETAIL,
      series: {
        prev: [
          { ...DETAIL.series.prev[0], id: 2742, requirement: 'breadcrumb' },
          { ...DETAIL.series.prev[0], requirement: 'active' },
        ],
        next: [{ ...DETAIL.series.prev[0], id: 2745, requirement: 'breadcrumb' }],
      },
    });
    expect(parsed.series.prev.map((ref) => ref.requirement)).toEqual(['breadcrumb', 'active']);
    expect(parsed.series.next[0]).toMatchObject({ id: 2745, requirement: 'breadcrumb' });
  });

  it('当系列前置 requirement 不在枚举内时应拒绝', () => {
    expect(
      questDetailSchema.safeParse({
        ...DETAIL,
        series: { prev: [{ ...DETAIL.series.prev[0], requirement: 'completed' }], next: [] },
      }).success,
    ).toBe(false);
  });

  it('当详情缺少 excluded / serverDisabled 字段时应拒绝', () => {
    const { excluded: _omitted, serverDisabled: _omitted2, ...withoutFlags } = DETAIL;
    expect(questDetailSchema.safeParse(withoutFlags).success).toBe(false);
    expect(questDetailSchema.safeParse({ ...withoutFlags, serverDisabled: false }).success).toBe(
      false,
    );
    expect(questDetailSchema.safeParse({ ...withoutFlags, excluded: false }).success).toBe(false);
    expect(questDetailSchema.parse({ ...DETAIL, excluded: true }).excluded).toBe(true);
    expect(questDetailSchema.parse({ ...DETAIL, serverDisabled: true }).serverDisabled).toBe(true);
  });
});

describe('itemQuestsSchema / questCategoryListSchema', () => {
  it('当物品任务反链带可选标记时应解析成功', () => {
    const parsed = itemQuestsSchema.parse({
      starts: [
        {
          id: 2,
          titleZh: '沙普塔隆的爪子',
          questLevel: 30,
          minLevel: 25,
          side: 2,
          isDaily: false,
          isRepeatable: false,
        },
      ],
      rewardedBy: [
        {
          id: 2744,
          titleZh: '永志不忘',
          questLevel: 60,
          minLevel: 55,
          side: 3,
          isDaily: false,
          isRepeatable: false,
          choice: true,
          count: 1,
        },
      ],
      requiredBy: [],
      providedFor: [],
    });
    expect(parsed.starts[0]?.id).toBe(2);
    expect(parsed.rewardedBy[0]).toMatchObject({ choice: true, count: 1 });
  });

  it('当物品任务反链缺少 starts 字段时应拒绝', () => {
    expect(
      itemQuestsSchema.safeParse({ rewardedBy: [], requiredBy: [], providedFor: [] }).success,
    ).toBe(false);
  });

  it('当任务数不是非负整数时应拒绝分类行', () => {
    expect(
      questCategoryListSchema.safeParse([{ id: 1, nameZh: '史诗', questCount: -1 }]).success,
    ).toBe(false);
  });
});
