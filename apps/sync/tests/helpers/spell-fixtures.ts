import type {
  SpellDbcTables,
  SpellEffectSource,
  SpellRow,
} from '../../src/extractors/spell.extractor.js';

/**
 * 法术解析器单测夹具：以 3.3.5.12340 zhCN DBC 真实行为样本（火球术 / 寒冰箭 / 治疗之环 / 霜火之箭 / 割裂 /
 * 暴风雪 / 造食术 / 佐拉虫卵），浮点列按 DBC 的 float32 精度读取（`fround`），其余列与真实值一致。
 */

const fround = Math.fround;

export const EMPTY_EFFECT: SpellEffectSource = Object.freeze({
  effect: 0,
  dieSides: 0,
  realPointsPerLevel: 0,
  basePoints: 0,
  mechanic: 0,
  implicitTargetA: 0,
  implicitTargetB: 0,
  radiusIndex: 0,
  aura: 0,
  auraPeriod: 0,
  amplitude: 0,
  chainTargets: 0,
  itemType: 0,
  miscValue: 0,
  miscValueB: 0,
  triggerSpell: 0,
  pointsPerCombo: 0,
  bonusCoefficient: 0,
});

type SpellOverrides = Partial<Omit<SpellRow, 'effects'>> & {
  readonly effects?: readonly Partial<SpellEffectSource>[];
};

/** 构造 SpellRow：未给字段补 0 / 空串，效果槽不足 3 个补空槽 */
export function makeSpell(overrides: SpellOverrides = {}): SpellRow {
  const { effects, ...rest } = overrides;
  const filled = (effects ?? []).map((partial) => ({ ...EMPTY_EFFECT, ...partial }));
  while (filled.length < 3) filled.push(EMPTY_EFFECT);
  return {
    id: 0,
    category: 0,
    dispelType: 0,
    mechanic: 0,
    attributes: 0,
    attributesEx: 0,
    attributesEx2: 0,
    attributesEx3: 0,
    attributesEx4: 0,
    attributesEx5: 0,
    attributesEx6: 0,
    attributesEx7: 0,
    castingTimeIndex: 1,
    recoveryTime: 0,
    categoryRecoveryTime: 0,
    procChance: 0,
    procCharges: 0,
    baseLevel: 0,
    spellLevel: 0,
    maxLevel: 0,
    durationIndex: 0,
    powerType: 0,
    manaCost: 0,
    manaCostPerLevel: 0,
    manaPerSecond: 0,
    manaCostPct: 0,
    rangeIndex: 0,
    reagents: [],
    toolItemIds: [],
    equippedItemClass: -1,
    equippedSubClassMask: 0,
    equippedInvTypeMask: 0,
    spellIconId: 0,
    nameZh: '',
    rankZh: '',
    descriptionZh: '',
    auraDescriptionZh: '',
    startRecoveryCategory: 0,
    startRecoveryTime: 0,
    maxTargetLevel: 0,
    maxTargets: 0,
    stackAmount: 0,
    schoolMask: 0,
    descriptionVariablesId: 0,
    ...rest,
    effects: filled,
  };
}

type TableOverrides = Partial<{
  castTimes: SpellDbcTables['castTimes'];
  durations: SpellDbcTables['durations'];
  radii: SpellDbcTables['radii'];
  ranges: SpellDbcTables['ranges'];
  descriptionVariables: SpellDbcTables['descriptionVariables'];
}>;

/** SpellDescriptionVariables 167：霜火 / 冰霜穿透天赋倍率链（zhCN 真实文本，`\r\n` 分行） */
export const VARIABLES_167 =
  '$arctic1=$?s31674[${1.01}][${1}]\r\n' +
  '$arctic2=$?s31675[${1.02}][${$<arctic1>}]\r\n' +
  '$arctic3=$?s31676[${1.03}][${$<arctic2>}]\r\n' +
  '$arctic4=$?s31677[${1.04}][${$<arctic3>}]\r\n' +
  '$arctic5=$?s31678[${1.05}][${$<arctic4>}]\r\n' +
  '$piercing1=$?s11151[${1.02}][${1}]\r\n' +
  '$piercing2=$?s12952[${1.04}][${$<piercing1>}]\r\n' +
  '$piercing3=$?s12953[${1.06}][${$<piercing2>}]\r\n' +
  '$mult=${$<arctic5>*$<piercing3>}';

/** SpellDescriptionVariables 165：割裂的时长变量（正文未引用） */
export const VARIABLES_165 = '$dur=$?s54818[${8}][${6}]';

/** 关联表样本：SpellCastTimes / SpellDuration / SpellRadius / SpellRange 真实行 */
export function makeTables(overrides: TableOverrides = {}): SpellDbcTables {
  return {
    spells: [],
    icons: new Map(),
    castTimes:
      overrides.castTimes ??
      new Map([
        [1, { base: 0, perLevel: 0, min: 0 }],
        [5, { base: 2000, perLevel: 0, min: 2000 }],
        [14, { base: 3000, perLevel: 0, min: 3000 }],
        [16, { base: 1500, perLevel: 0, min: 1500 }],
      ]),
    durations:
      overrides.durations ??
      new Map([
        [4, { duration: 120000, perLevel: 0, max: 120000 }],
        [9, { duration: 30000, perLevel: 0, max: 30000 }],
        [18, { duration: 20000, perLevel: 0, max: 20000 }],
        [27, { duration: 3000, perLevel: 0, max: 3000 }],
        [28, { duration: 5000, perLevel: 0, max: 5000 }],
        [29, { duration: 12000, perLevel: 0, max: 12000 }],
        [31, { duration: 8000, perLevel: 0, max: 8000 }],
        [35, { duration: 4000, perLevel: 0, max: 4000 }],
        [105, { duration: 9000, perLevel: 0, max: 9000 }],
      ]),
    radii:
      overrides.radii ??
      new Map([
        [14, { radius: 8, max: 8 }],
        [18, { radius: 15, max: 15 }],
      ]),
    ranges:
      overrides.ranges ??
      new Map([
        [1, { min1: 0, min2: 0, max1: 0, max2: 0, flags: 0, nameZh: '自身', shortZh: '自身' }],
        [
          2,
          { min1: 0, min2: 0, max1: 5, max2: 5, flags: 1, nameZh: '作战范围', shortZh: '作战范围' },
        ],
        [4, { min1: 0, min2: 0, max1: 30, max2: 30, flags: 0, nameZh: '中程', shortZh: '中程' }],
        [5, { min1: 0, min2: 0, max1: 40, max2: 40, flags: 0, nameZh: '较远', shortZh: '较远' }],
        [
          35,
          { min1: 0, min2: 0, max1: 35, max2: 35, flags: 0, nameZh: '中远程', shortZh: '中远程' },
        ],
        [
          135,
          { min1: 0, min2: 0, max1: 100, max2: 100, flags: 0, nameZh: 'Tower', shortZh: 'Tower' },
        ],
      ]),
    mechanics: new Map(),
    dispelTypes: new Map(),
    difficulties: new Map(),
    descriptionVariables:
      overrides.descriptionVariables ??
      new Map([
        [165, VARIABLES_165],
        [167, VARIABLES_167],
      ]),
    skillLines: [],
    skillLineAbilities: [],
    glyphs: new Map(),
    talents: [],
    talentTabs: new Map(),
  };
}

const TRIGGERED_DOT = (period: number, base: number): SpellEffectSource => ({
  ...EMPTY_EFFECT,
  effect: 6,
  dieSides: 1,
  basePoints: base,
  implicitTargetA: 6,
  aura: 3,
  auraPeriod: period,
});

/** 火球术 等级 1（133）：1–5 级，直接伤害 + 2 秒一跳的持续伤害 */
export const FIREBALL = makeSpell({
  id: 133,
  attributes: 0x10000,
  castingTimeIndex: 16,
  procChance: 101,
  baseLevel: 1,
  spellLevel: 1,
  maxLevel: 5,
  durationIndex: 35,
  manaCostPct: 8,
  rangeIndex: 35,
  spellIconId: 185,
  nameZh: '火球术',
  rankZh: '等级 1',
  startRecoveryCategory: 133,
  startRecoveryTime: 1500,
  schoolMask: 4,
  effects: [
    {
      effect: 2,
      dieSides: 9,
      realPointsPerLevel: fround(0.6),
      basePoints: 13,
      implicitTargetA: 6,
      bonusCoefficient: fround(0.123),
    },
    TRIGGERED_DOT(2000, 0),
  ],
  descriptionZh: '发射一枚火球攻击目标，对其造成$s1点火焰伤害，并在$d内造成额外的$o2点火焰伤害。',
  auraDescriptionZh: '每$t2秒$s2点火焰伤害。',
});

/** 寒冰箭 等级 1（116）：4–8 级，公式引用描述变量 167 的 `$<mult>` */
export const FROSTBOLT = makeSpell({
  id: 116,
  dispelType: 1,
  attributes: 0x10000,
  castingTimeIndex: 16,
  procChance: 101,
  baseLevel: 4,
  spellLevel: 4,
  maxLevel: 8,
  durationIndex: 28,
  manaCostPct: 6,
  rangeIndex: 4,
  spellIconId: 188,
  nameZh: '寒冰箭',
  rankZh: '等级 1',
  startRecoveryCategory: 133,
  startRecoveryTime: 1500,
  schoolMask: 16,
  descriptionVariablesId: 167,
  effects: [
    {
      ...EMPTY_EFFECT,
      effect: 6,
      dieSides: 1,
      basePoints: -41,
      mechanic: 11,
      implicitTargetA: 6,
      aura: 33,
    },
    {
      ...EMPTY_EFFECT,
      effect: 2,
      dieSides: 3,
      realPointsPerLevel: fround(0.5),
      basePoints: 17,
      implicitTargetA: 6,
      bonusCoefficient: fround(0.172),
    },
    {
      ...EMPTY_EFFECT,
      effect: 6,
      dieSides: 1,
      basePoints: -1,
      implicitTargetA: 6,
      aura: 118,
      miscValue: 127,
    },
  ],
  descriptionZh:
    '向目标射出一支寒冰箭，对其造成${$m2*$<mult>}至${$M2*$<mult>}点冰霜伤害，并使其移动速度降低$s1%，持续$d。',
  auraDescriptionZh: '移动速度降低$s1%。',
});

/** 治疗之环 等级 1（34861）：50–54 级，`$?s55675` 已学会天赋取假分支，`$a1` 半径 */
export const CIRCLE_OF_HEALING = makeSpell({
  id: 34861,
  category: 1204,
  attributes: 0x10000,
  categoryRecoveryTime: 6000,
  procChance: 101,
  baseLevel: 50,
  spellLevel: 50,
  maxLevel: 54,
  manaCostPct: 21,
  rangeIndex: 5,
  spellIconId: 2214,
  nameZh: '治疗之环',
  rankZh: '等级 1',
  startRecoveryCategory: 133,
  startRecoveryTime: 1500,
  schoolMask: 2,
  effects: [
    {
      ...EMPTY_EFFECT,
      effect: 10,
      dieSides: 37,
      realPointsPerLevel: 1,
      basePoints: 342,
      implicitTargetA: 63,
      implicitTargetB: 31,
      radiusIndex: 18,
      bonusCoefficient: fround(0.402),
    },
  ],
  descriptionZh:
    '治疗友方目标及其身边半径$a1码范围内的最多$?s55675[6][5]名小队或团队成员，恢复$s1点生命值。',
});

/** 霜火之箭 等级 1（44614）：75–79 级，`$o3` 跳数 × 单跳量 */
export const FROSTFIRE_BOLT = makeSpell({
  id: 44614,
  dispelType: 1,
  attributes: 0x10000,
  castingTimeIndex: 14,
  procChance: 101,
  baseLevel: 75,
  spellLevel: 75,
  maxLevel: 79,
  durationIndex: 105,
  manaCostPct: 14,
  rangeIndex: 5,
  spellIconId: 2946,
  nameZh: '霜火之箭',
  rankZh: '等级 1',
  startRecoveryCategory: 133,
  startRecoveryTime: 1500,
  schoolMask: 20,
  descriptionVariablesId: 167,
  effects: [
    {
      ...EMPTY_EFFECT,
      effect: 6,
      dieSides: 1,
      basePoints: -41,
      mechanic: 11,
      implicitTargetA: 6,
      aura: 33,
    },
    {
      ...EMPTY_EFFECT,
      effect: 2,
      dieSides: 103,
      realPointsPerLevel: fround(3.9),
      basePoints: 628,
      implicitTargetA: 6,
      bonusCoefficient: fround(0.857),
    },
    TRIGGERED_DOT(3000, 19),
  ],
  descriptionZh:
    '对敌人施放霜火之箭，造成${$m2*$<mult>}至${$M2*$<mult>}点霜火伤害，使其移动速度降低$s1%，并在$d内造成$o3点额外的霜火伤害。这个法术会检查目标的魔法抗性，对其造成抗性较低的那一系法术伤害。',
  auraDescriptionZh: '移动速度降低$s1%。每$t3秒$s3点霜火伤害。',
});

/** 割裂 等级 1（1079）：无 MaxLevel，连击点公式含 `$b1` 与属性变量 `$AP`（不可求值，保留公式文本） */
export const RUPTURE = makeSpell({
  id: 1079,
  mechanic: 15,
  attributes: 0x40010,
  attributesEx: 0x100200,
  procChance: 101,
  baseLevel: 20,
  spellLevel: 20,
  durationIndex: 29,
  powerType: 3,
  manaCost: 30,
  rangeIndex: 2,
  spellIconId: 108,
  nameZh: '割裂',
  rankZh: '等级 1',
  startRecoveryCategory: 133,
  startRecoveryTime: 1000,
  schoolMask: 1,
  descriptionVariablesId: 165,
  effects: [
    {
      ...EMPTY_EFFECT,
      effect: 6,
      dieSides: 1,
      basePoints: 2,
      mechanic: 15,
      implicitTargetA: 6,
      aura: 3,
      auraPeriod: 2000,
      pointsPerCombo: 4,
    },
  ],
  descriptionZh:
    '终结技，使目标在一段时间内受到持续的伤害。根据连击点数和攻击强度决定伤害总量：\n' +
    '   1点：$d内${($m1+$b1*1+0.01*$AP)*6}点伤害。\n' +
    '   2点：$d内${($m1+$b1*2+0.02*$AP)*6}点伤害。\n' +
    '   3点：$d内${($m1+$b1*3+0.03*$AP)*6}点伤害。\n' +
    '   4点：$d内${($m1+$b1*4+0.04*$AP)*6}点伤害。\n' +
    '   5点：$d内${($m1+$b1*5+0.05*$AP)*6}点伤害。',
  auraDescriptionZh: '每$t1秒因流血受到一次伤害。',
});

/** 暴风雪 等级 1（10）：跨法术引用 `$10d` / `$42208m1` / `$42208s1` */
export const BLIZZARD = makeSpell({
  id: 10,
  attributes: 0x10000,
  attributesEx: 0x1000008c,
  procChance: 100,
  baseLevel: 20,
  spellLevel: 20,
  maxLevel: 25,
  durationIndex: 31,
  manaCostPct: 74,
  rangeIndex: 4,
  spellIconId: 285,
  nameZh: '暴风雪',
  rankZh: '等级 1',
  startRecoveryCategory: 133,
  startRecoveryTime: 1500,
  schoolMask: 16,
  descriptionVariablesId: 167,
  effects: [
    {
      ...EMPTY_EFFECT,
      effect: 27,
      dieSides: 1,
      realPointsPerLevel: fround(0.1),
      basePoints: 24,
      implicitTargetA: 28,
      radiusIndex: 14,
      aura: 4,
      bonusCoefficient: fround(0.119),
    },
    {
      ...EMPTY_EFFECT,
      effect: 6,
      implicitTargetA: 1,
      aura: 23,
      auraPeriod: 1000,
      triggerSpell: 42208,
    },
  ],
  descriptionZh:
    '破碎的冰块从天而降，在$10d内对目标区域中的敌人造成${$42208m1*8*$<mult>}点冰霜伤害。',
  auraDescriptionZh: '每$t1秒$42208s1点冰霜伤害。',
});

/** 暴风雪的周期触发法术（42208）：20–25 级，单跳 36–36（80 级封顶 25 级后 +0） */
export const BLIZZARD_TRIGGER = makeSpell({
  id: 42208,
  attributesEx: 0x88,
  procChance: 101,
  baseLevel: 20,
  spellLevel: 20,
  maxLevel: 25,
  rangeIndex: 135,
  spellIconId: 285,
  nameZh: '暴风雪',
  rankZh: '等级 1',
  startRecoveryCategory: 133,
  schoolMask: 16,
  descriptionVariablesId: 167,
  effects: [
    {
      ...EMPTY_EFFECT,
      effect: 2,
      dieSides: 1,
      realPointsPerLevel: fround(0.1),
      basePoints: 35,
      implicitTargetA: 76,
      implicitTargetB: 16,
      radiusIndex: 14,
      bonusCoefficient: fround(0.143),
    },
  ],
  descriptionZh:
    '破碎的冰块从天而降，在$10d内对目标区域中的敌人造成${$42208m1*8*$<mult>}点冰霜伤害。',
});

/** 造食术 等级 1（587）：6–15 级，`$s1` 按 80 级折算为 20，`$g他:她;` 性别分支 */
export const CONJURE_FOOD = makeSpell({
  id: 587,
  attributes: 0x10000,
  attributesEx: 0x20000,
  castingTimeIndex: 14,
  procChance: 101,
  baseLevel: 6,
  spellLevel: 6,
  maxLevel: 15,
  manaCostPct: 40,
  rangeIndex: 1,
  spellIconId: 1437,
  nameZh: '造食术',
  rankZh: '等级 1',
  startRecoveryCategory: 133,
  startRecoveryTime: 1500,
  schoolMask: 64,
  effects: [
    {
      ...EMPTY_EFFECT,
      effect: 24,
      dieSides: 1,
      realPointsPerLevel: 2,
      basePoints: 1,
      implicitTargetA: 1,
      itemType: 5349,
    },
  ],
  descriptionZh:
    '用魔法合成$s1块魔法松饼以供法师和$g他:她;的盟友食用。\n\n这些物品会在持有者登出游戏超过15分钟之后消失。',
});

/** 佐拉虫卵（19453）：`$l这:每;` 单复数取「这」 */
export const SILITHID_EGG = makeSpell({
  id: 19453,
  attributes: 0x10,
  durationIndex: 9,
  procChance: 101,
  rangeIndex: 1,
  spellIconId: 263,
  nameZh: '佐拉虫卵',
  startRecoveryCategory: 0,
  schoolMask: 1,
  effects: [
    {
      ...EMPTY_EFFECT,
      effect: 28,
      dieSides: 1,
      implicitTargetA: 32,
      radiusIndex: 15,
      miscValue: 12276,
      miscValueB: 64,
    },
  ],
  descriptionZh: '产下$s1枚佐拉虫卵，$l这:每;枚虫卵中会孵出一只佐拉巨蜂。',
});

/** 隐形术（66）：`$?s54354[...]` 取假分支后仍含 `$66d` / `$32612d` 跨法术时长 */
export const INVISIBILITY = makeSpell({
  id: 66,
  category: 1162,
  dispelType: 6,
  attributes: 0x110000,
  attributesEx: 0x20000,
  recoveryTime: 180000,
  procChance: 101,
  baseLevel: 68,
  spellLevel: 68,
  durationIndex: 27,
  manaCostPct: 16,
  rangeIndex: 1,
  spellIconId: 2308,
  nameZh: '隐形术',
  startRecoveryCategory: 133,
  startRecoveryTime: 1500,
  schoolMask: 64,
  effects: [
    {
      ...EMPTY_EFFECT,
      effect: 6,
      dieSides: 1,
      basePoints: -1,
      implicitTargetA: 1,
      aura: 23,
      auraPeriod: 1000,
      triggerSpell: 35009,
    },
  ],
  descriptionZh:
    '$?s54354[使施法者立刻隐形，清除所有仇恨。][使施法者在$66d内保持隐形，每秒降低一定的威胁值。]如果你做出任何动作，或者受到任何动作的影响，这个效果就会消失。在隐形状态下，你只能看到其他的隐形目标和那些可以看到隐形单位的人。效果持续$32612d。',
  auraDescriptionZh: '正在隐形。',
});

/** 隐形术持续时间引用（32612）：3 分钟 */
export const INVISIBILITY_AURA = makeSpell({ id: 32612, durationIndex: 18 });

export const GOLDEN_SPELLS: readonly SpellRow[] = [
  FIREBALL,
  FROSTBOLT,
  CIRCLE_OF_HEALING,
  FROSTFIRE_BOLT,
  RUPTURE,
  BLIZZARD,
  BLIZZARD_TRIGGER,
  CONJURE_FOOD,
  SILITHID_EGG,
  INVISIBILITY,
  INVISIBILITY_AURA,
];

export const GOLDEN_SPELLS_BY_ID: ReadonlyMap<number, SpellRow> = new Map(
  GOLDEN_SPELLS.map((spell) => [spell.id, spell] as const),
);
