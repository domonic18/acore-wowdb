/**
 * Lock.dbc 解析结果 → 物体开启需求。
 *
 * Lock 每行有 8 组「开启方式」：Type（0 无 / 1 物品 / 2 技能 / 3 法术）、Index（LockType.dbc ID）、Skill（所需技能值）。
 * 物体列表的 req_skill_* 只关心技能方式；一把锁若同时可用钥匙与开锁开启，取要求最低的技能以便列表给出可满足的门槛。
 */

/** Lock.Type：以技能开启 */
export const LOCK_KEY_TYPE_SKILL = 2;

export interface LockKey {
  readonly type: number;
  /** LockType.dbc ID */
  readonly index: number;
  readonly skill: number;
}

export interface LockEntry {
  readonly id: number;
  readonly keys: readonly LockKey[];
}

export interface LockRequirement {
  /** SkillLine.dbc ID；无技能需求为 0 */
  readonly skillLineId: number;
  readonly skillValue: number;
  /** LockType.dbc ID；无技能需求为 0 */
  readonly lockTypeId: number;
}

export const NO_LOCK_REQUIREMENT: LockRequirement = {
  skillLineId: 0,
  skillValue: 0,
  lockTypeId: 0,
};

/**
 * LockType.dbc ID → SkillLine.dbc ID。客户端两张表无显式关联，此映射为 3.3.5a 语义约定：
 * 1 开锁 → 633 开锁；2 草药学 → 182 草药学；3 采矿 → 186 采矿；19 钓鱼 → 356 钓鱼；20 铭文 → 773 铭文。
 * 其余 LockType（打开 / 解除陷阱 / DND / 爆破）不是采集职业技能，不映射。
 */
export const LOCK_TYPE_SKILL_LINES: Readonly<Record<number, number>> = {
  1: 633,
  2: 182,
  3: 186,
  19: 356,
  20: 773,
};

/** 纯函数：零数据库 / 零文件 I/O。 */
export function resolveLockRequirement(lock: LockEntry | undefined): LockRequirement {
  if (!lock) return NO_LOCK_REQUIREMENT;
  let best: LockRequirement | null = null;
  for (const key of lock.keys) {
    if (key.type !== LOCK_KEY_TYPE_SKILL) continue;
    const skillLineId = LOCK_TYPE_SKILL_LINES[key.index];
    if (skillLineId === undefined) continue;
    if (!best || key.skill < best.skillValue) {
      best = { skillLineId, skillValue: key.skill, lockTypeId: key.index };
    }
  }
  return best ?? NO_LOCK_REQUIREMENT;
}
