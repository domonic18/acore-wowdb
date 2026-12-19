import { describe, expect, it } from 'vitest';

import {
  MAX_PLAYER_LEVEL,
  computeQuestMoneyMaxLevel,
  computeQuestXp,
  computeQuestXpAtQuestLevel,
  resolveQuestMoney,
  resolveQuestRepReward,
  type QuestFactionRewardTable,
  type QuestMoneyTable,
  type QuestXpTable,
} from './quest-rewards.js';

/** QuestXP.dbc 真实行（ID + Difficulty_1..10） */
const XP_ROWS: readonly (readonly [number, readonly number[]])[] = [
  [1, [0, 10, 20, 40, 60, 80, 100, 120, 160, 0]],
  [2, [0, 15, 45, 85, 130, 170, 215, 255, 340, 0]],
  [10, [0, 85, 210, 420, 630, 840, 1050, 1250, 1680, 0]],
  [60, [0, 955, 2380, 4750, 7150, 9550, 11900, 14300, 19100, 0]],
  [80, [0, 2200, 5500, 11050, 16550, 22050, 27550, 33100, 44100, 0]],
];
const xpTable: QuestXpTable = new Map(XP_ROWS);

/** quest_money_reward 真实行（Money0..9） */
const MONEY_ROWS: readonly (readonly [number, readonly number[]])[] = [
  [10, [0, 35, 85, 175, 250, 350, 700, 1000, 1300, 0]],
  [60, [0, 900, 2300, 4500, 7000, 9000, 18000, 27000, 36000, 0]],
  [80, [0, 7400, 19000, 37000, 58000, 74000, 148000, 222000, 296000, 0]],
];
const moneyTable: QuestMoneyTable = new Map(MONEY_ROWS);

/** QuestFactionReward.dbc：行 1 增益、行 2 损失 */
const factionRewardTable: QuestFactionRewardTable = new Map([
  [1, [0, 10, 25, 75, 150, 250, 350, 500, 1000, 5]],
  [2, [0, -10, -25, -75, -150, -250, -350, -500, -1000, -5]],
]);

describe('computeQuestXp', () => {
  it.each([
    // 永志不忘（2744）：60 级难度 5，同级 9550；高 5 级仍在 10 倍档
    [60, 60, 5, 9550],
    [60, 65, 5, 9550],
    [60, 55, 5, 9550],
    // diffFactor = 2×(60−70)+20 = 0 → 钳到 1 → 955 → 25 档取整 950
    [60, 70, 5, 950],
    [60, 80, 5, 950],
    // diffFactor 4 → 3820 → 50 档取整 3800
    [60, 68, 5, 3800],
    // 5 档取整
    [1, 1, 1, 10],
    // 10 档取整
    [2, 2, 8, 340],
    [10, 10, 2, 210],
    // 25 档取整：630 → 625
    [10, 10, 4, 625],
    // 50 档取整：8×1680/10 = 1344 → 1350
    [10, 16, 8, 1350],
    // diffFactor 8 → 36 → 5 档 35
    [2, 8, 2, 35],
  ])(
    '当任务 %i 级 / 玩家 %i 级 / 难度 %i 时应得经验 %i',
    (questLevel, playerLevel, xpDifficulty, expected) => {
      expect(computeQuestXp(questLevel, playerLevel, xpDifficulty, xpTable)).toBe(expected);
    },
  );

  it.each([
    ['难度 0', 60, 60, 0],
    ['难度 9', 60, 60, 9],
    ['难度越界', 60, 60, 10],
    ['难度为负', 60, 60, -1],
    ['任务等级 0', 0, 10, 5],
    ['任务等级超表', 81, 80, 5],
  ])('当 %s 时应得 0 经验', (_label, questLevel, playerLevel, xpDifficulty) => {
    expect(computeQuestXp(questLevel, playerLevel, xpDifficulty, xpTable)).toBe(0);
  });

  it('当任务为动态等级（-1）时应以玩家等级查表', () => {
    // 玩家 60 级 → 按 60 级行、diffFactor 10 → 9550
    expect(computeQuestXp(-1, 60, 5, xpTable)).toBe(9550);
    expect(computeQuestXp(-1, 10, 2, xpTable)).toBe(210);
  });
});

describe('computeQuestXpAtQuestLevel', () => {
  it.each([
    [60, 5, 9550],
    [10, 2, 210],
    [30, 5, 0],
    [0, 5, 0],
  ])('当任务 %i 级 / 难度 %i 时应展示任务等级经验 %i', (questLevel, xpDifficulty, expected) => {
    expect(computeQuestXpAtQuestLevel(questLevel, xpDifficulty, xpTable)).toBe(expected);
  });

  it('当任务为动态等级时应按满级 80 展示', () => {
    expect(computeQuestXpAtQuestLevel(-1, 5, xpTable)).toBe(22050);
  });
});

describe('computeQuestMoneyMaxLevel', () => {
  it('当任务 60 级难度 5 时应为满级经验 × 6', () => {
    expect(computeQuestMoneyMaxLevel(60, 5, xpTable)).toBe(950 * 6);
  });

  it('当任务为动态等级时应按满级行计算', () => {
    expect(computeQuestMoneyMaxLevel(-1, 5, xpTable)).toBe(22050 * 6);
  });
});

describe('resolveQuestMoney', () => {
  it('当 RewardMoney 为负（需上交）时应全部为 0', () => {
    expect(resolveQuestMoney(-10000, 0, 30, moneyTable)).toEqual({
      moneyAtQuestLevel: 0,
      moneyMin: 0,
      moneyMax: 0,
    });
  });

  it('当无难度覆盖时应直接取 RewardMoney', () => {
    expect(resolveQuestMoney(200, 0, 16, moneyTable)).toEqual({
      moneyAtQuestLevel: 200,
      moneyMin: 200,
      moneyMax: 200,
    });
  });

  it('当难度覆盖时应用 quest_money_reward 并给出非零区间', () => {
    expect(resolveQuestMoney(0, 2, 10, moneyTable)).toEqual({
      moneyAtQuestLevel: 85,
      moneyMin: 85,
      moneyMax: 19000,
    });
    expect(resolveQuestMoney(0, 5, 60, moneyTable)).toEqual({
      moneyAtQuestLevel: 9000,
      moneyMin: 350,
      moneyMax: 74000,
    });
  });

  it('当难度覆盖时动态等级任务应按满级行取值', () => {
    expect(resolveQuestMoney(100, 1, -1, moneyTable)).toEqual({
      moneyAtQuestLevel: 7400,
      moneyMin: 35,
      moneyMax: 7400,
    });
  });

  it('当表值为 0 时应回落到 RewardMoney 且区间不含 0', () => {
    expect(resolveQuestMoney(500, 9, 10, moneyTable)).toEqual({
      moneyAtQuestLevel: 500,
      moneyMin: 500,
      moneyMax: 500,
    });
    expect(resolveQuestMoney(500, 0, 10, moneyTable)).toEqual({
      moneyAtQuestLevel: 500,
      moneyMin: 500,
      moneyMax: 500,
    });
  });
});

describe('resolveQuestRepReward', () => {
  // 正值查增益行 1、负值查损失行 2（源库 RewardFactionValue 全为正）
  it.each([
    ['(-3, 0)', -3, 0, -75],
    ['(-9, 0)', -9, 0, -5],
    ['(5, 0)', 5, 0, 250],
    ['(7, 0)', 7, 0, 500],
    ['(0, 0)', 0, 0, 0],
    ['(3, 25000)', 3, 25000, 250],
    ['(-2, -1500)', -2, -1500, -15],
  ])('当声望参数为 %s 时应得声望 %i', (_label, valueId, override, expected) => {
    expect(resolveQuestRepReward(valueId, override, factionRewardTable)).toBe(expected);
  });

  it('当声望表缺少对应行时应得 0', () => {
    expect(resolveQuestRepReward(-3, 0, new Map())).toBe(0);
    expect(resolveQuestRepReward(11, 0, factionRewardTable)).toBe(0);
  });
});

describe('MAX_PLAYER_LEVEL', () => {
  it('应为 80', () => {
    expect(MAX_PLAYER_LEVEL).toBe(80);
  });
});
