import { describe, expect, it } from 'vitest';

import {
  BLIZZARD,
  CIRCLE_OF_HEALING,
  CONJURE_FOOD,
  FIREBALL,
  FROSTFIRE_BOLT,
  RUPTURE,
  SILITHID_EGG,
  makeSpell,
  makeTables,
} from '../../tests/helpers/spell-fixtures.js';
import {
  applyAmountOperator,
  calculateAmountForCurrent,
  getEffectAmount,
  getEnchantmentEffects,
  getItemCreateEffects,
  getTaughtSpells,
  getTriggeredSpells,
  hasInternalName,
  hidesCooldown,
  hidesRange,
  isChanneled,
  isHiddenSpell,
  isPassive,
  isTradeSkill,
  replacesAutoHit,
  requiresAmmo,
  resolveCastTimeMs,
  resolveCategoryFromSkillCategory,
  resolveCooldownMs,
  resolveDurationMs,
  resolveMountCreatureId,
  resolveMountSpeed,
  resolveMountType,
  resolveRecipeThresholds,
  SPELL_ATTR0_HIDDEN_CLIENTSIDE,
  SPELL_ATTR0_ON_NEXT_SWING,
  SPELL_ATTR0_PASSIVE,
  SPELL_ATTR0_REQ_AMMO,
  SPELL_ATTR0_TRADESPELL,
  SPELL_ATTR1_CHANNELED,
  SPELL_ATTR3_DONT_DISPLAY_RANGE,
  SPELL_ATTR6_DONT_DISPLAY_COOLDOWN,
  SPELL_ATTR7_IS_CHEAT_SPELL,
  SPELL_AURA_MOUNTED,
  SPELL_EFFECT_APPLY_AURA,
  SPELL_EFFECT_CREATE_ITEM,
  SPELL_EFFECT_ENCHANT_ITEM,
  SPELL_EFFECT_LEARN_PET_SPELL,
  SPELL_EFFECT_LEARN_SPELL,
  SPELL_EFFECT_SUMMON,
  SPELL_EFFECT_TRADE_SKILL,
} from './spell-values.js';

const tables = makeTables();

describe('getEffectAmount', () => {
  it.each([
    ['DieSides 为面数，最小值 = Base + 1', { dieSides: 9, basePoints: 13 }, { min: 14, max: 22 }],
    ['DieSides 为 0 时最小值 = 最大值 = Base', { dieSides: 0, basePoints: 5 }, { min: 5, max: 5 }],
    ['DieSides 为 1 时区间宽 1', { dieSides: 1, basePoints: 0 }, { min: 1, max: 1 }],
    ['负 Base 按有符号数参与', { dieSides: 1, basePoints: -41 }, { min: -40, max: -40 }],
  ])('当 %s 时应返回对应区间', (_name, effect, expected) => {
    expect(getEffectAmount({ ...FIREBALL.effects[0]!, ...effect })).toEqual(expected);
  });
});

describe('calculateAmountForCurrent', () => {
  it('当角色等级高于 MaxLevel 时应按 MaxLevel 封顶叠加 RPPL（火球术 80 级 → 16到24）', () => {
    expect(calculateAmountForCurrent(FIREBALL, 1)).toEqual({ min: 16, max: 24 });
    expect(calculateAmountForCurrent(FIREBALL, 1, 80)).toEqual({ min: 16, max: 24 });
  });

  it('当角色等级等于 BaseLevel 时应不加成长（火球术 1 级 → 14到22）', () => {
    expect(calculateAmountForCurrent(FIREBALL, 1, 1)).toEqual({ min: 14, max: 22 });
  });

  it('当角色等级低于 BaseLevel 时应按 BaseLevel 计', () => {
    expect(calculateAmountForCurrent(FROSTFIRE_BOLT, 2, 1)).toEqual({ min: 629, max: 731 });
    expect(calculateAmountForCurrent(FROSTFIRE_BOLT, 2)).toEqual({ min: 644, max: 746 });
  });

  it('当 RPPL 为 0 或 MaxLevel 为 0 时应只返回基础区间', () => {
    expect(calculateAmountForCurrent(RUPTURE, 1)).toEqual({ min: 3, max: 3 });
  });

  it('当给定跳数时应把基础值与成长同时乘以跳数（火球术持续伤害 2 跳 → 2）', () => {
    expect(calculateAmountForCurrent(FIREBALL, 2, 80, 2)).toEqual({ min: 2, max: 2 });
  });

  it('当给定运算符时应先对最小值 / 最大值 / RPPL 施加运算再叠加成长', () => {
    const spell = makeSpell({
      effects: [{ effect: 2, dieSides: 10, basePoints: 100, realPointsPerLevel: 2 }],
    });
    expect(calculateAmountForCurrent(spell, 1, 80, 1, { op: '/', arg: 10 })).toEqual({
      min: 10.1 + 16,
      max: 27,
    });
  });

  it('当效果槽位不存在时应返回 0', () => {
    expect(calculateAmountForCurrent(FIREBALL, 3)).toEqual({ min: 0, max: 0 });
    expect(calculateAmountForCurrent(FIREBALL, 4)).toEqual({ min: 0, max: 0 });
  });
});

describe('applyAmountOperator', () => {
  it.each([
    ['+', 100, 10, 110],
    ['-', 100, 10, 90],
    ['*', 100, 10, 1000],
    ['/', 100, 10, 10],
    ['%', 100, 7, 2],
  ] as const)('当运算符为 %s 时应得到 %i', (op, value, arg, expected) => {
    expect(applyAmountOperator(value, { op, arg })).toBe(expected);
  });

  it('当运算符为空时应原样返回', () => {
    expect(applyAmountOperator(42, null)).toBe(42);
  });
});

describe('resolveCastTimeMs', () => {
  it('当施法时间表无成长时应返回基础值（火球术 1500ms）', () => {
    expect(resolveCastTimeMs(FIREBALL, tables)).toBe(1500);
  });

  it('当按等级插值低于下限时应取下限，高于 MaxLevel 时应封顶', () => {
    const scaling = makeTables({
      castTimes: new Map([[1, { base: 1000, perLevel: 100, min: 1500 }]]),
    });
    const spell = makeSpell({ baseLevel: 10, maxLevel: 20 });
    expect(resolveCastTimeMs(spell, scaling, 12)).toBe(1500);
    expect(resolveCastTimeMs(spell, scaling, 15)).toBe(1500);
    expect(resolveCastTimeMs(spell, scaling, 18)).toBe(1800);
    expect(resolveCastTimeMs(spell, scaling, 80)).toBe(2000);
    expect(resolveCastTimeMs(spell, scaling, 5)).toBe(1500);
  });

  it('当法术需要弹药时应追加 500ms（射击速度）', () => {
    const spell = makeSpell({ castingTimeIndex: 5, attributes: SPELL_ATTR0_REQ_AMMO });
    expect(resolveCastTimeMs(spell, tables)).toBe(2500);
  });
});

describe('resolveCooldownMs / resolveDurationMs', () => {
  it('当冷却分属 RecoveryTime 与 CategoryRecoveryTime 时应取较大者', () => {
    expect(resolveCooldownMs(CIRCLE_OF_HEALING)).toBe(6000);
    expect(resolveCooldownMs(makeSpell({ recoveryTime: 3000, categoryRecoveryTime: 1000 }))).toBe(
      3000,
    );
    expect(resolveCooldownMs(FIREBALL)).toBe(0);
  });

  it('当持续时间为 SpellDuration 基础值且索引缺失时应为 0', () => {
    expect(resolveDurationMs(FIREBALL, tables)).toBe(4000);
    expect(resolveDurationMs(SILITHID_EGG, tables)).toBe(30000);
    expect(resolveDurationMs(makeSpell({ durationIndex: 99 }), tables)).toBe(0);
  });
});

describe('法术标记谓词', () => {
  it.each([
    ['引导法术', isChanneled, SPELL_ATTR1_CHANNELED, 'attributesEx'],
    ['替换普通攻击', replacesAutoHit, SPELL_ATTR0_ON_NEXT_SWING, 'attributes'],
    ['替换普通攻击（隐藏距离）', hidesRange, SPELL_ATTR0_ON_NEXT_SWING, 'attributes'],
    ['被动法术', isPassive, SPELL_ATTR0_PASSIVE, 'attributes'],
    ['需要弹药', requiresAmmo, SPELL_ATTR0_REQ_AMMO, 'attributes'],
    ['客户端隐藏', isHiddenSpell, SPELL_ATTR0_HIDDEN_CLIENTSIDE, 'attributes'],
    ['作弊法术', isHiddenSpell, SPELL_ATTR7_IS_CHEAT_SPELL, 'attributesEx7'],
    ['不显示距离', hidesRange, SPELL_ATTR3_DONT_DISPLAY_RANGE, 'attributesEx3'],
    ['不显示冷却', hidesCooldown, SPELL_ATTR6_DONT_DISPLAY_COOLDOWN, 'attributesEx6'],
  ] as const)('当 %s 标记置位时应识别为真', (_name, predicate, flag, field) => {
    expect(predicate(makeSpell({ [field]: flag }))).toBe(true);
    expect(predicate(makeSpell())).toBe(false);
  });

  it('当法术为下一次近战攻击时也应隐藏距离（割裂不带该标记，仅 DONT_DISPLAY_RANGE）', () => {
    expect(hidesRange(makeSpell({ attributes: 0x400 }))).toBe(true);
    expect(hidesRange(RUPTURE)).toBe(false);
    expect(hidesRange(makeSpell({ attributesEx3: SPELL_ATTR3_DONT_DISPLAY_RANGE }))).toBe(true);
  });

  it('当首效果为 TradeSkill 或带 TRADESPELL 标记时应为专业配方', () => {
    expect(isTradeSkill(makeSpell({ effects: [{ effect: SPELL_EFFECT_TRADE_SKILL }] }))).toBe(true);
    expect(isTradeSkill(makeSpell({ attributes: SPELL_ATTR0_TRADESPELL }))).toBe(true);
    expect(isTradeSkill(FIREBALL)).toBe(false);
  });

  it.each([
    ['火球术 (OLD)', true],
    ['火球术(NYI)', true],
    ['火球术 (deprecated)', true],
    ['火球术', false],
  ])('当名称为 %s 时内部法术判定应为 %s', (nameZh, expected) => {
    expect(hasInternalName(makeSpell({ nameZh }))).toBe(expected);
    expect(hasInternalName(makeSpell({ rankZh: '(Deprecated)' }))).toBe(true);
  });
});

describe('效果槽位分类', () => {
  it('当效果产出物品时应返回槽位（含随机物品 / 法力宝石 / 光环 86）', () => {
    expect(getItemCreateEffects(CONJURE_FOOD)).toEqual([1]);
    expect(
      getItemCreateEffects(
        makeSpell({
          effects: [
            { effect: 59, itemType: 1 },
            { effect: SPELL_EFFECT_APPLY_AURA, aura: 86, itemType: 2 },
            { effect: SPELL_EFFECT_CREATE_ITEM },
          ],
        }),
      ),
    ).toEqual([1, 2]);
    expect(getItemCreateEffects(FIREBALL)).toEqual([]);
  });

  it('当效果触发其他法术时应返回槽位与目标法术 ID', () => {
    expect(getTriggeredSpells(BLIZZARD)).toEqual([{ effectIndex: 2, spellId: 42208 }]);
    expect(getTriggeredSpells(FIREBALL)).toEqual([]);
  });

  it('当效果教会其他法术时应返回槽位与目标法术 ID', () => {
    expect(
      getTaughtSpells(
        makeSpell({
          effects: [
            { effect: SPELL_EFFECT_LEARN_SPELL, triggerSpell: 133 },
            { effect: SPELL_EFFECT_LEARN_PET_SPELL, triggerSpell: 116 },
          ],
        }),
      ),
    ).toEqual([
      { effectIndex: 1, spellId: 133 },
      { effectIndex: 2, spellId: 116 },
    ]);
    expect(getTaughtSpells(makeSpell({ effects: [{ effect: SPELL_EFFECT_LEARN_SPELL }] }))).toEqual(
      [],
    );
  });

  it('当效果为附魔时应返回槽位', () => {
    expect(
      getEnchantmentEffects(
        makeSpell({
          effects: [{ effect: SPELL_EFFECT_ENCHANT_ITEM }, { effect: 54 }, { effect: 156 }],
        }),
      ),
    ).toEqual([1, 2, 3]);
  });
});

describe('坐骑口径', () => {
  it('当效果带 MOD_MOUNTED 光环时应取 miscValue 为坐骑生物 ID', () => {
    expect(
      resolveMountCreatureId(
        makeSpell({
          effects: [{ effect: SPELL_EFFECT_APPLY_AURA, aura: SPELL_AURA_MOUNTED, miscValue: 1234 }],
        }),
      ),
    ).toBe(1234);
    expect(resolveMountCreatureId(SILITHID_EGG)).toBeNull();
  });

  it.each([
    ['骑术 225', { requiredSkill: 762, requiredSkillRank: 225 }, 'flying', 280],
    ['骑术 300', { requiredSkill: 762, requiredSkillRank: 300 }, 'flying', 280],
    ['骑术 150', { requiredSkill: 762, requiredSkillRank: 150 }, 'ground', 100],
    ['骑术 75', { requiredSkill: 762, requiredSkillRank: 75 }, 'ground', 60],
    ['裁缝坐骑', { requiredSkill: 197, requiredSkillRank: 1 }, 'flying', 280],
    ['制皮坐骑', { requiredSkill: 202, requiredSkillRank: 1 }, 'flying', 280],
    ['无技能要求', null, 'ground', 60],
  ] as const)('当 %s 时应判定为 %s / %i%%', (_name, itemSkill, mountType, speed) => {
    expect(resolveMountType(itemSkill)).toBe(mountType);
    expect(resolveMountSpeed(mountType, itemSkill)).toBe(speed);
  });
});

describe('分类与配方难度', () => {
  it.each([
    [6, 5],
    [7, 1],
    [8, 6],
    [9, 4],
    [10, 7],
    [11, 3],
    [12, 9],
    [0, 0],
    [5, 0],
  ] as const)('当 SkillLine 分类为 %i 时应映射为本站分类 %i', (categoryId, expected) => {
    expect(resolveCategoryFromSkillCategory(categoryId)).toBe(expected);
  });

  it.each([
    ['亚麻披风', 1, 35, 60, { orange: 1, yellow: 18, green: 35, gray: 60 }],
    ['亚麻布卷', 1, 25, 50, { orange: 1, yellow: 13, green: 25, gray: 50 }],
    ['裁缝 75', 75, 100, 125, { orange: 75, yellow: 87, green: 100, gray: 125 }],
    ['非配方条目', 75, 0, 0, { orange: 75, yellow: 75, green: 75, gray: 75 }],
    ['绿色门槛低于学会等级', 100, 50, 150, { orange: 100, yellow: 100, green: 100, gray: 150 }],
  ])('当 %s 的难度阈值为 %i/%i/%i 时应得到客户端配色门槛', (_name, learn, low, high, expected) => {
    expect(resolveRecipeThresholds(learn, low, high)).toEqual(expected);
  });

  it('当召唤效果为 summon 时不应被识别为坐骑', () => {
    expect(
      resolveMountCreatureId(
        makeSpell({ effects: [{ effect: SPELL_EFFECT_SUMMON, miscValue: 12276 }] }),
      ),
    ).toBeNull();
  });
});
