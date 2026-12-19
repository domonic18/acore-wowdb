import { describe, expect, it } from 'vitest';

import { NO_LOCK_REQUIREMENT, resolveLockRequirement, type LockEntry } from './lock.js';

const lock = (id: number, ...keys: [type: number, index: number, skill: number][]): LockEntry => ({
  id,
  keys: keys.map(([type, index, skill]) => ({ type, index, skill })),
});

describe('resolveLockRequirement', () => {
  it('当无锁时应返回全零需求', () => {
    expect(resolveLockRequirement(undefined)).toEqual(NO_LOCK_REQUIREMENT);
    expect(resolveLockRequirement(lock(1))).toEqual(NO_LOCK_REQUIREMENT);
  });

  it('当锁为草药学技能时应映射到 SkillLine 182 并保留技能值', () => {
    expect(resolveLockRequirement(lock(29, [2, 2, 1]))).toEqual({
      skillLineId: 182,
      skillValue: 1,
      lockTypeId: 2,
    });
  });

  it('当锁为采矿 / 开锁 / 钓鱼时应分别映射到 186 / 633 / 356', () => {
    expect(resolveLockRequirement(lock(38, [2, 3, 65])).skillLineId).toBe(186);
    expect(resolveLockRequirement(lock(36, [2, 1, 125])).skillLineId).toBe(633);
    expect(resolveLockRequirement(lock(40, [2, 19, 0])).skillLineId).toBe(356);
  });

  it('当锁只有物品钥匙或非职业技能方式时应视为无技能需求', () => {
    expect(resolveLockRequirement(lock(5, [1, 1, 0]))).toEqual(NO_LOCK_REQUIREMENT);
    expect(resolveLockRequirement(lock(6, [2, 5, 0]))).toEqual(NO_LOCK_REQUIREMENT);
    expect(resolveLockRequirement(lock(7, [3, 1, 0]))).toEqual(NO_LOCK_REQUIREMENT);
  });

  it('当锁同时可用钥匙与开锁开启时应取技能方式', () => {
    expect(resolveLockRequirement(lock(9, [1, 1, 0], [2, 1, 225]))).toEqual({
      skillLineId: 633,
      skillValue: 225,
      lockTypeId: 1,
    });
  });

  it('当锁有多组技能方式时应取要求最低者', () => {
    expect(resolveLockRequirement(lock(11, [2, 1, 300], [2, 1, 150]))).toEqual({
      skillLineId: 633,
      skillValue: 150,
      lockTypeId: 1,
    });
  });
});
