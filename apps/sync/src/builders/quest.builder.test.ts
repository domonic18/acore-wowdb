import { CU_FLAGS, QUEST_FLAGS, type QuestDetailJson } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import type {
  QuestAddonRow,
  QuestExtractionResult,
  QuestLocaleEntry,
  QuestPoiPointRow,
  QuestPoiRow,
  QuestRelationRow,
  QuestTemplateRow,
} from '../extractors/quest.extractor.js';
import type { LiveZoneNode } from '../extractors/live.extractor.js';
import {
  buildQuestRecords,
  resolveQuestSide,
  resolveRootZoneId,
  type QuestBuildContext,
} from './quest.builder.js';

/** 与 parsers/quest-rewards.test.ts 同源的 QuestXP / quest_money_reward / QuestFactionReward 真实行 */
const xpTable = new Map<number, readonly number[]>([
  [1, [0, 10, 20, 40, 60, 80, 100, 120, 160, 0]],
  [2, [0, 15, 45, 85, 130, 170, 215, 255, 340, 0]],
  [10, [0, 85, 210, 420, 630, 840, 1050, 1250, 1680, 0]],
  [60, [0, 955, 2380, 4750, 7150, 9550, 11900, 14300, 19100, 0]],
  [80, [0, 2200, 5500, 11050, 16550, 22050, 27550, 33100, 44100, 0]],
]);
const moneyTable = new Map<number, readonly number[]>([
  [10, [0, 35, 85, 175, 250, 350, 700, 1000, 1300, 0]],
  [60, [0, 900, 2300, 4500, 7000, 9000, 18000, 27000, 36000, 0]],
  [80, [0, 7400, 19000, 37000, 58000, 74000, 148000, 222000, 296000, 0]],
]);
const factionRewardTable = new Map<number, readonly number[]>([
  [1, [0, 10, 25, 75, 150, 250, 350, 500, 1000, 5]],
  [2, [0, -10, -25, -75, -150, -250, -350, -500, -1000, -5]],
]);

/** 永志不忘（2744）：60 级传说任务，击杀巫妖 10398，银白声望 +350，奖励 9550 经验 / 1 金 74 银 */
function makeTemplate(overrides: Partial<QuestTemplateRow> = {}): QuestTemplateRow {
  return {
    id: 2744,
    questType: 1,
    questLevel: 60,
    minLevel: 55,
    questSortId: -344,
    questInfoId: 83,
    suggestedPlayers: 0,
    requiredRepFaction1: 0,
    requiredRepFaction2: 0,
    requiredRepValue1: 0,
    requiredRepValue2: 0,
    rewardNextQuest: 0,
    xpDifficulty: 5,
    rewardMoney: 17400,
    moneyDifficulty: 0,
    displaySpellId: 0,
    spellCastId: 0,
    honorAddition: 0,
    honorKills: 0,
    startItemId: 0,
    flags: 8,
    requiredPlayerKills: 0,
    rewardItems: [],
    itemDrops: [],
    choiceItems: [],
    poiContinent: 0,
    poiX: 0,
    poiY: 0,
    titleId: 0,
    bonusTalents: 0,
    arenaPoints: 0,
    repRewards: [{ factionId: 529, valueId: 5, override: 0 }],
    timeAllowedSec: 0,
    allowableRaces: 0,
    titleEn: 'Lightbringer',
    objectivesEn: 'Slay the Lich.',
    detailsEn: 'The Lich dwells in the crypt.',
    areaDescriptionEn: 'Hearthglen',
    completedEn: 'You have slain the Lich.',
    objectives: [{ objectiveIndex: 0, id: 10398, count: 1, textEn: 'Lich slain' }],
    requiredItems: [],
    ...overrides,
  };
}

const ADDON: QuestAddonRow = {
  maxLevel: 0,
  allowableClasses: 0,
  sourceSpellId: 0,
  prevQuestId: 0,
  nextQuestId: 0,
  exclusiveGroup: 0,
  breadcrumbForQuestId: 0,
  rewardMailTemplateId: 0,
  rewardMailDelay: 0,
  requiredSkillId: 0,
  requiredSkillPoints: 0,
  requiredMinRepFaction: 0,
  requiredMaxRepFaction: 0,
  requiredMinRepValue: 0,
  requiredMaxRepValue: 0,
  providedItemCount: 0,
  specialFlags: 0,
};

const LOCALE_2744: QuestLocaleEntry = {
  titleZh: '永志不忘',
  detailsZh: '巫妖栖息在墓穴深处。',
  objectivesZh: '杀死巫妖。',
  endTextZh: '壁炉谷',
  completedTextZh: '你消灭了巫妖。',
  objectiveTextZh: ['巫妖已击杀', '', '', ''],
};

function makeExtraction(overrides: Partial<QuestExtractionResult> = {}): QuestExtractionResult {
  return {
    templates: [makeTemplate()],
    addons: new Map([[2744, ADDON]]),
    locales: new Map([[2744, LOCALE_2744]]),
    texts: new Map([
      [
        2744,
        {
          offerRewardTextEn: 'You are rewarded.',
          requestItemsTextEn: 'Progress?',
          offerRewardTextZh: '你有资格获得奖赏。',
          requestItemsTextZh: '完成得怎么样了？',
        },
      ],
    ]),
    poi: [],
    poiPoints: [],
    npcStarters: [],
    npcEnders: [],
    objectStarters: [],
    objectEnders: [],
    itemStarters: [],
    factionChanges: [],
    xpTable,
    moneyTable,
    factionRewardTable,
    sortNameZh: new Map([[344, '传说']]),
    typeNameZh: new Map([[83, '传说']]),
    factionNameZh: new Map([[529, '银色北伐军']]),
    dbcFingerprint: 'QX:00000000,QF:00000000,QS:00000000,QI:00000000,FC:00000000',
    sourceAnchor: 'quest_template:count=1,max_entry=2744',
    totalSourceCount: 1,
    ...overrides,
  };
}

function zone(
  id: number,
  nameZh: string,
  parentZoneId: number | null,
  overrides: Partial<LiveZoneNode> = {},
): LiveZoneNode {
  return {
    id,
    nameZh,
    nameEn: '',
    parentZoneId,
    mapId: 0,
    worldMapAreaIds: [],
    bounds: null,
    floorBounds: [],
    ...overrides,
  };
}

function makeContext(overrides: Partial<QuestBuildContext> = {}): QuestBuildContext {
  return {
    liveZones: new Map([
      [12, zone(12, '艾尔文森林', null)],
      [429, zone(429, '水晶湖', 12)],
      [1, zone(1, '循环甲', 2)],
      [2, zone(2, '循环乙', 1)],
    ]),
    liveItemIds: new Set([22742, 22743, 22589]),
    liveCreatureIds: new Set([10398, 11000]),
    liveObjectIds: new Set([1731, 1740]),
    disabledQuestIds: new Set(),
    ...overrides,
  };
}

function detailOf(result: ReturnType<typeof buildQuestRecords>, index = 0): QuestDetailJson {
  return result.records[index]?.detail_json as unknown as QuestDetailJson;
}

describe('resolveQuestSide', () => {
  it.each([
    ['0 不限', 0, 3],
    ['全掩码不限', 0xffffffff, 3],
    ['联盟全种族', 1101, 1],
    ['部落全种族', 690, 2],
    ['双方全种族', 1791, 3],
    ['仅人类', 1, 1],
    ['仅兽人', 2, 2],
    ['人 + 兽人', 3, 3],
  ])('当 AllowableRaces 为 %s 时应为 %i', (_label, mask, expected) => {
    expect(resolveQuestSide(mask)).toBe(expected);
  });
});

describe('resolveRootZoneId', () => {
  const liveZones = makeContext().liveZones;

  it('当区域为根时应返回自身', () => {
    expect(resolveRootZoneId(12, liveZones)).toBe(12);
  });

  it('当区域为子区域时应上溯到根', () => {
    expect(resolveRootZoneId(429, liveZones)).toBe(12);
  });

  it('当区域不在区域表时应返回 null', () => {
    expect(resolveRootZoneId(9999, liveZones)).toBeNull();
  });

  it('当父区域成环时应在上溯中断处返回而不死循环', () => {
    expect(resolveRootZoneId(1, liveZones)).toBe(2);
  });
});

describe('buildQuestRecords · 宽表字段', () => {
  it('当任务为普通区域 / 分类排序时应写入原值、根区域、阵营与中文名', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [makeTemplate({ questSortId: 429, allowableRaces: 1101 })],
      }),
      makeContext(),
    );
    expect(result.records[0]).toMatchObject({
      id: 2744,
      title_zh: '永志不忘',
      title_en: 'Lightbringer',
      zone_or_sort: 429,
      zone_id: 12,
      quest_level: 60,
      min_level: 55,
      quest_type: 83,
      side: 1,
      quest_flags: 8,
      is_daily: false,
      is_repeatable: false,
      exclusive_group: 0,
      reward_xp: 9550,
      reward_money: 17400,
      cu_flags: 0,
    });
    expect(result.searchIndex[0]).toMatchObject({
      entity_type: 'quest',
      entity_id: 2744,
      name_zh: '永志不忘',
      name_en: 'Lightbringer',
      sub_text_zh: '水晶湖',
      quality: -1,
      item_level: 60,
      req_level: 55,
      cu_flags: 0,
    });
    expect(result.searchIndex[0]?.popularity).toBeGreaterThan(0);
  });

  it('当分类排序时应以分类名为副标题且根区域为 null', () => {
    const result = buildQuestRecords(makeExtraction(), makeContext());
    expect(result.records[0]).toMatchObject({ zone_or_sort: -344, zone_id: null, side: 3 });
    expect(result.searchIndex[0]).toMatchObject({ sub_text_zh: '传说' });
    expect(detailOf(result)).toMatchObject({ sortNameZh: '传说', typeNameZh: '传说' });
  });

  it('当 QuestSortID 为 0 时应以类型名为副标题', () => {
    const result = buildQuestRecords(
      makeExtraction({ templates: [makeTemplate({ questSortId: 0 })] }),
      makeContext(),
    );
    expect(result.records[0]).toMatchObject({ zone_or_sort: 0, zone_id: null });
    expect(result.searchIndex[0]?.sub_text_zh).toBe('传说');
  });

  it('当 QuestSortID 指向未知区域时应保留原值但根区域为 null', () => {
    const result = buildQuestRecords(
      makeExtraction({ templates: [makeTemplate({ questSortId: 3456 })] }),
      makeContext(),
    );
    expect(result.records[0]).toMatchObject({ zone_or_sort: 3456, zone_id: null });
    expect(result.searchIndex[0]?.sub_text_zh).toBe('传说');
  });

  it('当为动态等级（-1）时应按 0 存并以满级 80 计算奖励', () => {
    const result = buildQuestRecords(
      makeExtraction({ templates: [makeTemplate({ questLevel: -1 })] }),
      makeContext(),
    );
    // 动态等级任务不带难度覆盖时金钱仍取基础值
    expect(result.records[0]).toMatchObject({
      quest_level: 0,
      reward_xp: 22050,
      reward_money: 17400,
    });
    expect(detailOf(result)).toMatchObject({ levelDynamic: true });
    expect(detailOf(result).rewards.moneyMaxLevel).toBe(22050 * 6);
  });

  it('当任务等级超过玩家上限时应按 80 存且经验按原等级查表为 0', () => {
    const result = buildQuestRecords(
      makeExtraction({ templates: [makeTemplate({ questLevel: 82, minLevel: 80 })] }),
      makeContext(),
    );
    expect(result.records[0]).toMatchObject({ quest_level: 80, min_level: 80, reward_xp: 0 });
    expect(detailOf(result)).toMatchObject({ levelDynamic: false });
  });

  it('当带 NO_MONEY_FROM_XP 时满级折算金钱应为 0，否则为满级经验 × 6', () => {
    const withFlag = buildQuestRecords(
      makeExtraction({ templates: [makeTemplate({ flags: 8 | QUEST_FLAGS.NO_MONEY_FROM_XP })] }),
      makeContext(),
    );
    expect(detailOf(withFlag).rewards.moneyMaxLevel).toBe(0);
    expect(detailOf(buildQuestRecords(makeExtraction(), makeContext())).rewards.moneyMaxLevel).toBe(
      950 * 6,
    );
  });

  it('当带 DAILY / REPEATABLE 标志时应置对应开关', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [makeTemplate({ flags: 8 | QUEST_FLAGS.DAILY })],
        addons: new Map([[2744, { ...ADDON, specialFlags: 0x1 }]]),
      }),
      makeContext(),
    );
    expect(result.records[0]).toMatchObject({ is_daily: true, is_repeatable: true });
  });

  it('当为 TRACKING / UNAVAILABLE 或 MinLevel 超过 80 时应带排除标记且不进来源', () => {
    const tracking = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate({
            flags: 8 | QUEST_FLAGS.TRACKING,
            rewardItems: [{ itemId: 22742, count: 1 }],
          }),
        ],
      }),
      makeContext(),
    );
    expect(tracking.records[0]?.cu_flags).toBe(CU_FLAGS.EXCLUDE_FOR_LISTVIEW);
    expect(tracking.searchIndex[0]?.popularity).toBe(0);
    expect(tracking.itemSourceRows).toEqual([]);

    const disabled = buildQuestRecords(
      makeExtraction({ templates: [makeTemplate({ minLevel: 255 })] }),
      makeContext(),
    );
    expect(disabled.records[0]).toMatchObject({
      min_level: 255,
      cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    });
    expect(disabled.searchIndex[0]?.popularity).toBe(0);
  });

  it('当任务在核心 disables 表中时应叠加 SERVER_DISABLED、排除出列表且不进来源', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate({ rewardItems: [{ itemId: 22742, count: 1 }] }),
          makeTemplate({ id: 2, rewardItems: [{ itemId: 22743, count: 1 }] }),
        ],
      }),
      makeContext({ disabledQuestIds: new Set([2744]) }),
    );
    const byId = new Map(result.records.map((row) => [row.id, row]));
    expect(byId.get(2744)?.cu_flags).toBe(CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.SERVER_DISABLED);
    expect(result.searchIndex.find((row) => row.entity_id === 2744)).toMatchObject({
      cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.SERVER_DISABLED,
      popularity: 0,
    });
    expect(byId.get(2)?.cu_flags).toBe(0);
    // 禁用任务的奖励不算获取途径：只有任务 2 的奖励进来源
    expect(result.itemSourceRows.map((row) => row.ref_id)).toEqual([2]);
  });

  it('当缺少 zhCN 文本时应回落英文，标题两者皆空时用占位', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate({ id: 2, titleEn: '', objectivesEn: '', detailsEn: '' }),
          makeTemplate({ id: 3, titleEn: "Sharptalon's Claw" }),
        ],
        locales: new Map(),
        texts: new Map(),
      }),
      makeContext(),
    );
    expect(result.records.map((row) => row.title_zh)).toEqual(['任务 #2', "Sharptalon's Claw"]);
    expect(detailOf(result, 1).text.zh).toEqual(detailOf(result, 1).text.en);
    expect(detailOf(result, 1).text.en.objectives).toBe('Slay the Lich.');
  });
});

describe('buildQuestRecords · detail_json', () => {
  it('当 zhCN 文本齐全时应六段各就各位（EndText → areaDescription、CompletedText → completed）', () => {
    const zh = detailOf(buildQuestRecords(makeExtraction(), makeContext())).text;
    expect(zh.zh).toEqual({
      objectives: '杀死巫妖。',
      details: '巫妖栖息在墓穴深处。',
      offerReward: '你有资格获得奖赏。',
      requestItems: '完成得怎么样了？',
      completed: '你消灭了巫妖。',
      areaDescription: '壁炉谷',
    });
    expect(zh.en).toMatchObject({ offerReward: 'You are rewarded.', requestItems: 'Progress?' });
  });

  it('当 zhCN 某段为空时应仅该段回落英文', () => {
    const result = buildQuestRecords(
      makeExtraction({
        locales: new Map([[2744, { ...LOCALE_2744, detailsZh: '', completedTextZh: '' }]]),
      }),
      makeContext(),
    );
    expect(detailOf(result).text.zh).toMatchObject({
      details: 'The Lich dwells in the crypt.',
      completed: 'You have slain the Lich.',
      objectives: '杀死巫妖。',
    });
  });

  it('当目标含 npc / 物体 / 物品 / 击杀玩家时应按此顺序最多 11 条且槽位文本对齐', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate({
            objectives: [
              { objectiveIndex: 0, id: 10398, count: 1, textEn: 'Lich slain' },
              { objectiveIndex: 1, id: -1731, count: 3, textEn: 'Crypt cracked' },
              { objectiveIndex: 2, id: 11000, count: 2, textEn: 'Ghoul down' },
              { objectiveIndex: 3, id: -1740, count: 1, textEn: 'Chest opened' },
            ],
            requiredItems: Array.from({ length: 6 }, (_, i) => ({
              itemId: 22742 + i,
              count: i + 1,
            })),
            requiredPlayerKills: 5,
          }),
        ],
        locales: new Map([
          [
            2744,
            {
              ...LOCALE_2744,
              objectiveTextZh: ['巫妖已击杀', '墓穴已开启', '食尸鬼倒下', '宝箱已开'],
            },
          ],
        ]),
      }),
      makeContext(),
    );
    const objectives = detailOf(result).objectives;
    expect(objectives).toHaveLength(11);
    expect(objectives.slice(0, 4)).toEqual([
      { type: 'npc', id: 10398, count: 1, textZh: '巫妖已击杀', textEn: 'Lich slain' },
      { type: 'object', id: 1731, count: 3, textZh: '墓穴已开启', textEn: 'Crypt cracked' },
      { type: 'npc', id: 11000, count: 2, textZh: '食尸鬼倒下', textEn: 'Ghoul down' },
      { type: 'object', id: 1740, count: 1, textZh: '宝箱已开', textEn: 'Chest opened' },
    ]);
    expect(objectives.slice(4, 10)).toEqual(
      Array.from({ length: 6 }, (_, i) => ({
        type: 'item',
        id: 22742 + i,
        count: i + 1,
        textZh: '',
        textEn: '',
      })),
    );
    expect(objectives[10]).toMatchObject({ type: 'player', id: 0, count: 5 });
  });

  it('当 npc 槽位有空缺时 ObjectiveText 仍应按原槽位取值', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate({
            objectives: [{ objectiveIndex: 3, id: 11000, count: 2, textEn: 'Third' }],
          }),
        ],
      }),
      makeContext(),
    );
    expect(detailOf(result).objectives[0]).toMatchObject({ id: 11000, textZh: '' });
  });

  it('当有需求字段时应映射 addon / 主表并解析开始物品与需上交金钱', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate({
            startItemId: 22589,
            rewardMoney: -10000,
            requiredPlayerKills: 3,
            timeAllowedSec: 600,
            requiredRepFaction1: 529,
            requiredRepValue1: 3000,
            allowableRaces: 690,
          }),
        ],
        addons: new Map([
          [
            2744,
            {
              ...ADDON,
              maxLevel: 70,
              allowableClasses: 1519,
              providedItemCount: 1,
              sourceSpellId: 1234,
            },
          ],
        ]),
      }),
      makeContext(),
    );
    const detail = detailOf(result);
    expect(detail.requirements).toMatchObject({
      maxLevel: 70,
      allowableClasses: 1519,
      allowableRaces: 690,
      sourceSpellId: 1234,
      startItem: { id: 22589, count: 1 },
      requiredMoney: 10000,
      requiredPlayerKills: 3,
      timeAllowedSec: 600,
      repObjectives: [{ factionId: 529, value: 3000 }],
    });
    expect(detail.rewards).toMatchObject({
      moneyBase: -10000,
      moneyAtQuestLevel: 0,
      moneyMin: 0,
      moneyMax: 0,
    });
    expect(result.records[0]).toMatchObject({ reward_money: 0 });
    // 开始物品反查（物品页「用于任务」）：线上存在才写关系，不存在计入 missingItemRefs
    expect(result.relations).toContainEqual({
      quest_id: 2744,
      relation_type: 'provided_item',
      ref_id: 22589,
    });

    const missing = buildQuestRecords(
      makeExtraction({
        templates: [makeTemplate({ startItemId: 99999999 })],
      }),
      makeContext(),
    );
    expect(missing.relations.filter((row) => row.relation_type === 'provided_item')).toEqual([]);
    expect(missing.skipped).toMatchObject({ missingItemRefs: 1 });
  });

  it('当奖励槽位有物品时应把固定 / 可选奖励原值写入 detail_json', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate({
            rewardItems: [
              { itemId: 22742, count: 1 },
              { itemId: 22589, count: 3 },
            ],
            choiceItems: [{ itemId: 22743, count: 2 }],
          }),
        ],
      }),
      makeContext(),
    );
    expect(detailOf(result).rewardItems).toEqual([
      { itemId: 22742, count: 1 },
      { itemId: 22589, count: 3 },
    ]);
    expect(detailOf(result).choiceItems).toEqual([{ itemId: 22743, count: 2 }]);
  });

  it('当难度覆盖金钱时应用 quest_money_reward 并写入区间', () => {
    const detail = detailOf(
      buildQuestRecords(
        makeExtraction({
          templates: [makeTemplate({ rewardMoney: 0, moneyDifficulty: 2, xpDifficulty: 0 })],
        }),
        makeContext(),
      ),
    );
    // 区间取全表难度列的非零最小 / 最大（10 级行 85 … 80 级行 19000）
    expect(detail.rewards).toMatchObject({
      moneyDifficulty: 2,
      moneyAtQuestLevel: 2300,
      moneyMin: 85,
      moneyMax: 19000,
    });
  });

  it('当有声望奖励时应查增益 / 损失行并优先 Override', () => {
    const detail = detailOf(
      buildQuestRecords(
        makeExtraction({
          templates: [
            makeTemplate({
              repRewards: [
                { factionId: 529, valueId: 5, override: 0 },
                { factionId: 81, valueId: -3, override: 0 },
                { factionId: 529, valueId: 3, override: 25000 },
              ],
            }),
          ],
          factionNameZh: new Map([[529, '银色北伐军']]),
        }),
        makeContext(),
      ),
    );
    expect(detail.repRewards).toEqual([
      { factionId: 529, factionNameZh: '银色北伐军', value: 250, valueId: 5, override: 0 },
      { factionId: 81, factionNameZh: '', value: -75, valueId: -3, override: 0 },
      { factionId: 529, factionNameZh: '银色北伐军', value: 250, valueId: 3, override: 25000 },
    ]);
  });

  it('当有阵营镜像任务时应双向记录 counterpart', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [makeTemplate(), makeTemplate({ id: 2745 })],
        factionChanges: [{ allianceId: 2744, hordeId: 2745 }],
      }),
      makeContext(),
    );
    expect(detailOf(result, 0).factionCounterpartId).toBe(2745);
    expect(detailOf(result, 1).factionCounterpartId).toBe(2744);
  });

  it('当有 POI 时应按任务内 0 基序号对齐点并截断到 32 个', () => {
    const poi: QuestPoiRow[] = [
      {
        questId: 2744,
        id: 0,
        objectiveIndex: 0,
        mapId: 0,
        worldMapAreaId: 23,
        floor: 0,
        priority: 0,
        flags: 0,
      },
      {
        questId: 2744,
        id: 1,
        objectiveIndex: -1,
        mapId: 1,
        worldMapAreaId: 141,
        floor: 0,
        priority: 1,
        flags: 0,
      },
    ];
    const poiPoints: QuestPoiPointRow[] = [
      { questId: 2744, poiIndex: 0, order: 0, x: 10, y: 20 },
      { questId: 2744, poiIndex: 0, order: 1, x: 11, y: 21 },
      ...Array.from({ length: 40 }, (_, i) => ({
        questId: 2744,
        poiIndex: 1,
        order: i,
        x: i,
        y: i,
      })),
      { questId: 9999, poiIndex: 0, order: 0, x: 1, y: 1 },
    ];
    const detail = detailOf(buildQuestRecords(makeExtraction({ poi, poiPoints }), makeContext()));
    expect(detail.poi).toHaveLength(2);
    expect(detail.poi[0]).toMatchObject({
      objectiveIndex: 0,
      mapId: 0,
      worldMapAreaId: 23,
      zoneId: null,
      points: [
        { x: 10, y: 20, areaX: null, areaY: null },
        { x: 11, y: 21, areaX: null, areaY: null },
      ],
    });
    expect(detail.poi[1]?.points).toHaveLength(32);
  });

  it('当 POI 没有点时应补空数组', () => {
    const detail = detailOf(
      buildQuestRecords(
        makeExtraction({
          poi: [
            {
              questId: 2744,
              id: 0,
              objectiveIndex: 1,
              mapId: 0,
              worldMapAreaId: 23,
              floor: 0,
              priority: 0,
              flags: 0,
            },
          ],
        }),
        makeContext(),
      ),
    );
    expect(detail.poi).toEqual([
      {
        objectiveIndex: 1,
        mapId: 0,
        worldMapAreaId: 23,
        floor: 0,
        priority: 0,
        zoneId: null,
        points: [],
      },
    ]);
  });

  it('当 POI 命中 WorldMapArea 时应投影区域与贴图百分比坐标', () => {
    const liveZones = new Map([
      [
        12,
        zone(12, '艾尔文森林', null, {
          mapId: 0,
          worldMapAreaIds: [23],
          bounds: { xMin: 0, xMax: 100, yMin: 0, yMax: 200 },
        }),
      ],
    ]);
    const detail = detailOf(
      buildQuestRecords(
        makeExtraction({
          poi: [
            {
              questId: 2744,
              id: 0,
              objectiveIndex: 0,
              mapId: 0,
              worldMapAreaId: 23,
              floor: 0,
              priority: 0,
              flags: 0,
            },
          ],
          poiPoints: [{ questId: 2744, poiIndex: 0, order: 0, x: 25, y: 50 }],
        }),
        makeContext({ liveZones }),
      ),
    );
    expect(detail.poi[0]).toMatchObject({
      zoneId: 12,
      points: [{ x: 25, y: 50, areaX: 75, areaY: 75 }],
    });
  });

  it('当 POI 为多楼层实例时应按楼层包围盒投影并夹到 0–100', () => {
    const liveZones = new Map([
      [
        1581,
        zone(1581, '死亡矿井', null, {
          mapId: 36,
          floorBounds: [
            { floor: 1, xMin: 0, xMax: 100, yMin: 0, yMax: 100 },
            { floor: 2, xMin: 100, xMax: 200, yMin: 100, yMax: 200 },
          ],
        }),
      ],
    ]);
    const detail = detailOf(
      buildQuestRecords(
        makeExtraction({
          poi: [
            {
              questId: 2744,
              id: 0,
              objectiveIndex: 0,
              mapId: 36,
              worldMapAreaId: 999,
              floor: 2,
              priority: 0,
              flags: 0,
            },
          ],
          poiPoints: [
            { questId: 2744, poiIndex: 0, order: 0, x: 150, y: 150 },
            { questId: 2744, poiIndex: 0, order: 1, x: 400, y: 0 },
          ],
        }),
        makeContext({ liveZones }),
      ),
    );
    expect(detail.poi[0]).toMatchObject({
      zoneId: 1581,
      points: [
        { x: 150, y: 150, areaX: 50, areaY: 50 },
        { x: 400, y: 0, areaX: 100, areaY: 0 },
      ],
    });
  });

  it('当 POI 为单楼层实例且 floor 为 0 时应回落唯一楼层包围盒', () => {
    const liveZones = new Map([
      [
        3456,
        zone(3456, '纳克萨玛斯', null, {
          mapId: 533,
          floorBounds: [{ floor: 1, xMin: 2886.6, xMax: 3615.8, yMin: -3734.1, yMax: -2640.3 }],
        }),
      ],
    ]);
    const detail = detailOf(
      buildQuestRecords(
        makeExtraction({
          poi: [
            {
              questId: 2744,
              id: 0,
              objectiveIndex: 0,
              mapId: 533,
              worldMapAreaId: 535,
              floor: 0,
              priority: 0,
              flags: 0,
            },
          ],
          poiPoints: [{ questId: 2744, poiIndex: 0, order: 0, x: 2896, y: -3324 }],
        }),
        makeContext({ liveZones }),
      ),
    );
    expect(detail.poi[0]?.zoneId).toBe(3456);
    const point = detail.poi[0]?.points[0];
    expect(point?.areaX).toBeCloseTo(((-2640.3 - -3324) / (-2640.3 - -3734.1)) * 100, 2);
    expect(point?.areaY).toBeCloseTo(((3615.8 - 2896) / (3615.8 - 2886.6)) * 100, 2);
  });

  it('当有 ItemDrop 时应保留槽位下标', () => {
    const detail = detailOf(
      buildQuestRecords(
        makeExtraction({
          templates: [
            makeTemplate({ itemDrops: [{ itemId: 22589, count: 1, objectiveIndex: 2 }] }),
          ],
        }),
        makeContext(),
      ),
    );
    expect(detail.itemDrops).toEqual([{ itemId: 22589, count: 1, objectiveIndex: 2 }]);
  });
});

describe('buildQuestRecords · 关系', () => {
  const STARTER: QuestRelationRow = { refId: 10398, questId: 2744 };

  it('当有接 / 交关系时应按实体类型写入并过滤线上不存在的实体', () => {
    const result = buildQuestRecords(
      makeExtraction({
        npcStarters: [STARTER, { refId: 99999, questId: 2744 }],
        npcEnders: [STARTER, STARTER],
        objectStarters: [{ refId: 1731, questId: 2744 }],
        objectEnders: [{ refId: 99999, questId: 2744 }],
        itemStarters: [
          { refId: 22589, questId: 2744 },
          { refId: 12345, questId: 2744 },
        ],
      }),
      makeContext(),
    );
    expect(result.relations).toEqual([
      { quest_id: 2744, relation_type: 'ender_npc', ref_id: 10398 },
      { quest_id: 2744, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 2744, relation_type: 'starter_item', ref_id: 22589 },
      { quest_id: 2744, relation_type: 'starter_npc', ref_id: 10398 },
      { quest_id: 2744, relation_type: 'starter_object', ref_id: 1731 },
    ]);
    expect(result.skipped).toEqual({
      missingCreatureRefs: 1,
      missingObjectRefs: 1,
      missingItemRefs: 1,
      missingQuestRefs: 0,
    });
  });

  it('当附属表含本轮模板外的任务时应直接忽略', () => {
    const result = buildQuestRecords(
      makeExtraction({ npcStarters: [STARTER, { refId: 11000, questId: 9999 }] }),
      makeContext(),
    );
    expect(result.relations).toEqual([
      { quest_id: 2744, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 2744, relation_type: 'starter_npc', ref_id: 10398 },
    ]);
    expect(result.skipped.missingCreatureRefs).toBe(0);
  });

  it('当有目标 / 需上交 / 奖励物品时应写入对应关系', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate({
            objectives: [{ objectiveIndex: 0, id: -1731, count: 1, textEn: '' }],
            requiredItems: [{ itemId: 22589, count: 4 }],
            rewardItems: [
              { itemId: 22742, count: 1 },
              { itemId: 12345, count: 1 },
            ],
            choiceItems: [{ itemId: 22743, count: 1 }],
          }),
        ],
      }),
      makeContext(),
    );
    expect(result.relations).toEqual([
      { quest_id: 2744, relation_type: 'objective_object', ref_id: 1731 },
      { quest_id: 2744, relation_type: 'required_item', ref_id: 22589 },
      { quest_id: 2744, relation_type: 'reward_choice_item', ref_id: 22743 },
      { quest_id: 2744, relation_type: 'reward_item', ref_id: 22742 },
    ]);
    expect(result.skipped.missingItemRefs).toBe(1);
  });

  it('当 addon 带前置 / 后续 / 面包屑时应按 AC 语义落关系', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate(),
          makeTemplate({ id: 2743 }),
          makeTemplate({ id: 2745 }),
          makeTemplate({ id: 2746, rewardNextQuest: 2745 }),
        ],
        addons: new Map([
          [2744, { ...ADDON, prevQuestId: 2743, nextQuestId: 2745, breadcrumbForQuestId: 2746 }],
          [2745, { ...ADDON, prevQuestId: -2743 }],
          [2746, { ...ADDON, nextQuestId: 9999 }],
        ]),
      }),
      makeContext(),
    );
    // 面包屑挂在目标任务上（quest_id = BreadcrumbForQuestId，ref_id = 引导任务本身）
    expect(result.relations).toEqual([
      { quest_id: 2743, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 2744, relation_type: 'next_quest', ref_id: 2745 },
      { quest_id: 2744, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 2744, relation_type: 'prev_quest', ref_id: 2743 },
      { quest_id: 2745, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 2745, relation_type: 'prev_quest_neg', ref_id: 2743 },
      { quest_id: 2746, relation_type: 'breadcrumb', ref_id: 2744 },
      { quest_id: 2746, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 2746, relation_type: 'reward_next_quest', ref_id: 2745 },
    ]);
    expect(result.skipped.missingQuestRefs).toBe(1);
  });
});

describe('buildQuestRecords · 互斥组 / 来源 / 排序', () => {
  it('当多任务同组时应两两互指，单成员组与不同原值组不互指', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate(),
          makeTemplate({ id: 2745 }),
          makeTemplate({ id: 2746 }),
          makeTemplate({ id: 2747 }),
          makeTemplate({ id: 2748 }),
        ],
        addons: new Map([
          [2744, { ...ADDON, exclusiveGroup: 5 }],
          [2745, { ...ADDON, exclusiveGroup: 5 }],
          [2746, { ...ADDON, exclusiveGroup: 5 }],
          [2747, { ...ADDON, exclusiveGroup: -5 }],
          [2748, { ...ADDON, exclusiveGroup: 7 }],
        ]),
      }),
      makeContext(),
    );
    const exclusive = result.relations.filter((row) => row.relation_type === 'exclusive_group');
    expect(exclusive).toEqual([
      { quest_id: 2744, relation_type: 'exclusive_group', ref_id: 2745 },
      { quest_id: 2744, relation_type: 'exclusive_group', ref_id: 2746 },
      { quest_id: 2745, relation_type: 'exclusive_group', ref_id: 2744 },
      { quest_id: 2745, relation_type: 'exclusive_group', ref_id: 2746 },
      { quest_id: 2746, relation_type: 'exclusive_group', ref_id: 2744 },
      { quest_id: 2746, relation_type: 'exclusive_group', ref_id: 2745 },
    ]);
    // 2747（-5）与 2748（7）各自单成员：没有互斥行，只剩模板目标行
    expect(result.relations.filter((row) => row.quest_id >= 2747)).toEqual([
      { quest_id: 2747, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 2748, relation_type: 'objective_npc', ref_id: 10398 },
    ]);
    expect(result.records.map((row) => row.exclusive_group)).toEqual([5, 5, 5, -5, 7]);
  });

  it('当奖励物品时应写入 quest 来源，固定奖励优先于可选奖励且只保留线上物品', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [
          makeTemplate({
            questSortId: 429,
            rewardItems: [
              { itemId: 22742, count: 1 },
              { itemId: 12345, count: 1 },
            ],
            choiceItems: [
              { itemId: 22742, count: 1 },
              { itemId: 22743, count: 1 },
            ],
          }),
        ],
      }),
      makeContext(),
    );
    expect(result.itemSourceRows).toEqual([
      {
        item_id: 22742,
        source_type: 'quest',
        ref_type: 'quest',
        ref_id: 2744,
        difficulty_tag: '',
        zone_id: 12,
        drop_chance: null,
        extra_json: { refNameZh: '永志不忘', refNameEn: 'Lightbringer', refLevel: 60 },
      },
      {
        item_id: 22743,
        source_type: 'quest',
        ref_type: 'quest',
        ref_id: 2744,
        difficulty_tag: '',
        zone_id: 12,
        drop_chance: null,
        extra_json: { refNameZh: '永志不忘', refNameEn: 'Lightbringer', refLevel: 60 },
      },
    ]);
    expect(result.skipped.missingItemRefs).toBe(1);
  });

  it('当输入乱序时应按主键稳定排序', () => {
    const result = buildQuestRecords(
      makeExtraction({
        templates: [makeTemplate({ id: 3 }), makeTemplate({ id: 1 }), makeTemplate({ id: 2 })],
        npcStarters: [
          { refId: 10398, questId: 3 },
          { refId: 11000, questId: 1 },
          { refId: 10398, questId: 1 },
        ],
      }),
      makeContext(),
    );
    expect(result.records.map((row) => row.id)).toEqual([1, 2, 3]);
    expect(result.searchIndex.map((row) => row.entity_id)).toEqual([1, 2, 3]);
    expect(result.relations).toEqual([
      { quest_id: 1, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 1, relation_type: 'starter_npc', ref_id: 10398 },
      { quest_id: 1, relation_type: 'starter_npc', ref_id: 11000 },
      { quest_id: 2, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 3, relation_type: 'objective_npc', ref_id: 10398 },
      { quest_id: 3, relation_type: 'starter_npc', ref_id: 10398 },
    ]);
  });
});
