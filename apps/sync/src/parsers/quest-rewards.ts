/**
 * 任务奖励口径（以 AzerothCore `Quest::XPValue` / `GetRewOrReqMoney` / `Player::RewardReputation` 为准）：
 * 经验取 QuestXP.dbc 按任务等级与难度档；金钱在 RewardMoneyDifficulty ≠ 0 时按 quest_money_reward 表覆盖；
 * 声望按 RewardFactionValue 查 QuestFactionReward.dbc（正值查增益行 1、负值查损失行 2），Override 非 0 时优先。
 * 全部为纯函数：零数据库 / 零文件 I/O。
 */

/** QuestXP.dbc：等级 → 10 档经验（下标 = RewardXPDifficulty，0 与 9 恒为 0） */
export type QuestXpTable = ReadonlyMap<number, readonly number[]>;

/** quest_money_reward：等级 → 10 档金钱（铜） */
export type QuestMoneyTable = ReadonlyMap<number, readonly number[]>;

/** QuestFactionReward.dbc：行 ID（1 增益行 / 2 损失行）→ 10 档声望（损失行为负数） */
export type QuestFactionRewardTable = ReadonlyMap<number, readonly number[]>;

export const MAX_PLAYER_LEVEL = 80;

function roundXp(xp: number): number {
  if (xp <= 100) return 5 * Math.floor((xp + 2) / 5);
  if (xp <= 500) return 10 * Math.floor((xp + 5) / 10);
  if (xp <= 1000) return 25 * Math.floor((xp + 12) / 25);
  return 50 * Math.floor((xp + 25) / 50);
}

/**
 * 玩家完成某等级任务的经验：`diffFactor = clamp(2 × (questLevel − playerLevel) + 20, 1, 10)`，
 * `xp = diffFactor × Exp[difficulty] / 10` 后按档取整。questLevel 为 -1（随玩家等级）时以 playerLevel 计。
 */
export function computeQuestXp(
  questLevel: number,
  playerLevel: number,
  xpDifficulty: number,
  xpTable: QuestXpTable,
): number {
  const level = questLevel === -1 ? playerLevel : questLevel;
  const exp = xpTable.get(level);
  if (!exp || xpDifficulty < 0 || xpDifficulty >= exp.length) return 0;

  let diffFactor = 2 * (level - playerLevel) + 20;
  diffFactor = Math.min(10, Math.max(1, diffFactor));
  return roundXp(Math.trunc((diffFactor * exp[xpDifficulty]!) / 10));
}

/** 任务等级下（玩家等级 = 任务等级）的经验，即列表与详情展示值；动态等级（-1）按满级 80 计 */
export function computeQuestXpAtQuestLevel(
  questLevel: number,
  xpDifficulty: number,
  xpTable: QuestXpTable,
): number {
  return computeQuestXp(
    questLevel,
    questLevel === -1 ? MAX_PLAYER_LEVEL : questLevel,
    xpDifficulty,
    xpTable,
  );
}

/** 满级折算金钱（铜）：`XPValue(80) × 6`；QuestLevel -1 的任务按 80 级计 */
export function computeQuestMoneyMaxLevel(
  questLevel: number,
  xpDifficulty: number,
  xpTable: QuestXpTable,
): number {
  return computeQuestXp(questLevel, MAX_PLAYER_LEVEL, xpDifficulty, xpTable) * 6;
}

export interface QuestMoneyResolution {
  /** 任务等级下的金钱（铜）；需上交金钱的为 0 */
  moneyAtQuestLevel: number;
  /** 难度表覆盖时各级非零值的最小 / 最大；不覆盖时与 moneyAtQuestLevel 相等 */
  moneyMin: number;
  moneyMax: number;
}

/**
 * 金钱奖励：RewardMoney < 0 为需上交（不产出奖励）；RewardMoneyDifficulty ≠ 0 时按玩家等级查表，
 * 表值为 0 的等级回落到 RewardMoney，故区间只取非零值。
 */
export function resolveQuestMoney(
  rewardMoney: number,
  rewardMoneyDifficulty: number,
  questLevel: number,
  moneyTable: QuestMoneyTable,
): QuestMoneyResolution {
  if (rewardMoney < 0) return { moneyAtQuestLevel: 0, moneyMin: 0, moneyMax: 0 };

  const level = questLevel === -1 ? MAX_PLAYER_LEVEL : questLevel;
  const atLevel =
    rewardMoneyDifficulty !== 0 ? (moneyTable.get(level)?.[rewardMoneyDifficulty] ?? 0) : 0;
  const moneyAtQuestLevel = atLevel !== 0 ? atLevel : rewardMoney;

  if (rewardMoneyDifficulty === 0) {
    return { moneyAtQuestLevel, moneyMin: moneyAtQuestLevel, moneyMax: moneyAtQuestLevel };
  }

  let min = moneyAtQuestLevel;
  let max = moneyAtQuestLevel;
  for (const row of moneyTable.values()) {
    const value = row[rewardMoneyDifficulty] ?? 0;
    if (value <= 0) continue;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { moneyAtQuestLevel, moneyMin: min, moneyMax: max };
}

/**
 * 声望奖励：Override ≠ 0 时为 Override / 100（C++ 整除向零截断）；
 * 否则 `row = (valueId < 0 ? 1 : 0) + 1`（正值查增益行 1、负值查损失行 2）、`field = |valueId|`。
 */
export function resolveQuestRepReward(
  valueId: number,
  override: number,
  factionRewardTable: QuestFactionRewardTable,
): number {
  if (override !== 0) return Math.trunc(override / 100);

  const row = (valueId < 0 ? 1 : 0) + 1;
  const field = Math.abs(valueId);
  return factionRewardTable.get(row)?.[field] ?? 0;
}
