import { describe, expect, it } from 'vitest';

import {
  itemRecipesSchema,
  itemSpellsSchema,
  mountListQuerySchema,
  mountSummarySchema,
  npcTrainsSchema,
  recipeSchema,
  spellDetailJsonSchema,
  spellDetailSchema,
  spellEffectSchema,
  spellListQuerySchema,
  spellRelatedSchema,
  spellSummarySchema,
  trainerNpcSchema,
} from './spell.js';

const SUMMARY = {
  id: 133,
  nameZh: '火球术',
  nameEn: '',
  rankZh: '等级 1',
  icon: 'spell_fire_flamebolt',
  categoryType: 1,
  schoolMask: 4,
  mechanic: 0,
  dispelType: 0,
  spellLevel: 1,
  classMask: 128,
  skillLineId: 237,
  castTimeMs: 1500,
  cooldownMs: 0,
  durationMs: 4000,
  isMount: false,
  trainingCost: 120,
  cuFlags: 0,
};

const EFFECT = {
  index: 1,
  effect: 2,
  aura: 0,
  mechanic: 0,
  min: 16,
  max: 24,
  baseMin: 14,
  baseMax: 22,
  perLevel: 0.6,
  ticks: 0,
  radiusYards: 0,
  auraPeriodMs: 0,
  amplitude: 0,
  chainTargets: 0,
  itemId: 0,
  creatureId: 0,
  miscValue: 0,
  miscValueB: 0,
  triggerSpellId: 0,
  pointsPerCombo: 0,
  bonusCoefficient: 0.123,
};

const DETAIL_JSON = {
  powerType: 0,
  powerCost: 0,
  powerCostPct: 8,
  powerCostPerLevel: 0,
  powerPerSecond: 0,
  range: { minHostile: 0, maxHostile: 35, maxFriend: 0, flags: 2, nameZh: '中远程' },
  attributes: [0x10000, 0, 0, 0, 0, 0, 0, 0],
  gcdMs: 1500,
  gcdCategory: 133,
  recoveryTimeMs: 0,
  categoryRecoveryTimeMs: 0,
  baseLevel: 1,
  maxLevel: 5,
  maxTargets: 0,
  maxTargetLevel: 0,
  stackAmount: 0,
  procChance: 101,
  procCharges: 0,
  equippedItemClass: -1,
  equippedSubClassMask: 0,
  equippedInvTypeMask: 0,
  reagents: [],
  toolItemIds: [],
  passive: false,
  channeled: false,
  requiresAmmo: false,
  replacesAutoHit: false,
  hidesRange: false,
  hidesCooldown: false,
  talent: null,
  effects: [EFFECT],
};

const SPELL_REF = {
  id: 133,
  nameZh: '火球术',
  rankZh: '等级 1',
  categoryType: 1,
  schoolMask: 4,
  spellLevel: 1,
};

const ITEM_REF = { id: 2578, nameZh: '配方：亚麻斗篷', quality: 1, trigger: 6 };

const NPC_REF = {
  id: 2119,
  nameZh: '詹妮亚·玛肯',
  subNameZh: '法师训练师',
  minLevel: 60,
  maxLevel: 60,
  rankType: 1,
};

describe('spellListQuerySchema', () => {
  it('当入参为空时应套用分页与排序默认值', () => {
    expect(spellListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
  });

  it('当职业为 CSV 多选时应去重解析为位掩码数组，空串视为未传', () => {
    const parsed = spellListQuerySchema.parse({ class: '128,64,128', school: '', category: '' });
    expect(parsed.class).toEqual([128, 64]);
    expect(parsed.school).toBeUndefined();
    expect(parsed.category).toBeUndefined();
  });

  it('当职业位掩码超出玩家职业范围或学派越界时应拒绝', () => {
    expect(() => spellListQuerySchema.parse({ class: '2048' })).toThrow();
    expect(spellListQuerySchema.parse({ class: '1024' }).class).toEqual([1024]);
    expect(() => spellListQuerySchema.parse({ school: '128' })).toThrow();
    expect(spellListQuerySchema.parse({ category: '9' }).category).toBe(9);
    expect(() => spellListQuerySchema.parse({ category: '10' })).toThrow();
    expect(() => spellListQuerySchema.parse({ minLevel: '81' })).toThrow();
  });

  it('当技能线以 CSV 多选并带雕文类型时应去重解析', () => {
    const parsed = spellListQuerySchema.parse({
      skillLineId: '101,124,101',
      glyphType: '1',
      class: '128',
    });
    expect(parsed.skillLineId).toEqual([101, 124]);
    expect(parsed.glyphType).toBe(1);
    expect(() => spellListQuerySchema.parse({ glyphType: '3' })).toThrow();
    expect(() => spellListQuerySchema.parse({ skillLineId: '0' })).toThrow();
  });
});

describe('spellSummarySchema / spellDetailSchema', () => {
  it('当列表行缺省英文与等级时应补默认值并保留训练费用', () => {
    const parsed = spellSummarySchema.parse({ ...SUMMARY, nameEn: undefined, rankZh: undefined });
    expect(parsed.nameEn).toBe('');
    expect(parsed.rankZh).toBe('');
    expect(parsed.trainingCost).toBe(120);
  });

  it('当训练费用为 null 时应接受（非训练师法术）', () => {
    expect(spellSummarySchema.parse({ ...SUMMARY, trainingCost: null }).trainingCost).toBeNull();
  });

  it('当分类或等级越界时应拒绝', () => {
    expect(() => spellSummarySchema.parse({ ...SUMMARY, categoryType: 10 })).toThrow();
    expect(() => spellSummarySchema.parse({ ...SUMMARY, spellLevel: 81 })).toThrow();
  });

  it('当 detail_json 只给必填键时应补齐全部默认值', () => {
    const parsed = spellDetailJsonSchema.parse({ powerType: 3, powerCost: 30 });
    expect(parsed.powerCostPct).toBe(0);
    expect(parsed.range).toBeNull();
    expect(parsed.attributes).toEqual([]);
    expect(parsed.equippedItemClass).toBe(-1);
    expect(parsed.passive).toBe(false);
    expect(parsed.talent).toBeNull();
    expect(parsed.effects).toEqual([]);
  });

  it('当效果超过 3 个槽位或属性字超过 8 个时应拒绝', () => {
    expect(() =>
      spellDetailJsonSchema.parse({ ...DETAIL_JSON, effects: [EFFECT, EFFECT, EFFECT, EFFECT] }),
    ).toThrow();
    expect(() =>
      spellDetailJsonSchema.parse({ ...DETAIL_JSON, attributes: [0, 0, 0, 0, 0, 0, 0, 0, 0] }),
    ).toThrow();
  });

  it('当半径为小数、距离为小数、光环编号超出 255 时应接受', () => {
    const parsed = spellDetailJsonSchema.parse({
      ...DETAIL_JSON,
      range: { minHostile: 0, maxHostile: 35.5, maxFriend: 0, flags: 2, nameZh: '中远程' },
      effects: [{ ...EFFECT, aura: 316, radiusYards: 3.5, amplitude: -3 }],
    });
    expect(parsed.effects[0]!.radiusYards).toBe(3.5);
    expect(parsed.effects[0]!.aura).toBe(316);
    expect(parsed.effects[0]!.amplitude).toBe(-3);
    expect(parsed.range?.maxHostile).toBe(35.5);
  });

  it('当详情的效果带联表实体时应接受 null 与完整引用', () => {
    const parsed = spellDetailSchema.parse({
      ...SUMMARY,
      descriptionRawZh: '对其造成$s1点火焰伤害',
      descriptionParsedZh: '对其造成16到24点火焰伤害',
      auraParsedZh: '',
      detail: DETAIL_JSON,
      effects: [
        { ...EFFECT, item: null, creature: { id: 12276, nameZh: '佐拉巨蜂' }, triggerSpell: null },
        {
          ...EFFECT,
          index: 2,
          item: { id: 5349, nameZh: '魔法松饼', quality: 1 },
          creature: null,
          triggerSpell: SPELL_REF,
        },
      ],
      reagents: [{ itemId: 4342, count: 1, nameZh: '火焰花' }],
    });
    expect(parsed.effects[1]!.triggerSpell?.nameZh).toBe('火球术');
    expect(parsed.effects[0]!.creature?.nameZh).toBe('佐拉巨蜂');
    expect(parsed.reagents[0]!.icon).toBe('');
    expect(spellEffectSchema.parse(parsed.effects[0]).item).toBeNull();
  });
});

describe('spellRelatedSchema / trainerNpcSchema', () => {
  const TRAINER = {
    ...NPC_REF,
    trainerType: 0,
    cost: 120,
    reqSkillId: 0,
    reqSkillValue: 0,
    reqLevel: 1,
    reqAbilities: [133],
  };

  it('当关联全部为空且无天赋时应补默认值', () => {
    const parsed = spellRelatedSchema.parse({
      triggeredByItems: [],
      taughtByItems: [],
      taughtBySpells: [],
      teaches: [],
      triggers: [],
      triggeredBy: [],
      castByNpcs: [],
      taughtByTrainers: [],
      talent: null,
    });
    expect(parsed.talent).toBeNull();
    expect(trainerNpcSchema.parse({ ...TRAINER, nameEn: undefined }).nameEn).toBe('');
  });

  it('当关联带物品 / NPC / 天赋时应接受', () => {
    const parsed = spellRelatedSchema.parse({
      triggeredByItems: [{ ...ITEM_REF, trigger: 1 }],
      taughtByItems: [ITEM_REF],
      taughtBySpells: [SPELL_REF],
      teaches: [SPELL_REF],
      triggers: [],
      triggeredBy: [SPELL_REF],
      castByNpcs: [NPC_REF],
      taughtByTrainers: [TRAINER],
      talent: {
        talentId: 1,
        nameZh: '火力冲击',
        tabId: 41,
        tabNameZh: '火焰',
        tier: 0,
        column: 1,
        maxRank: 3,
      },
    });
    expect(parsed.talent?.tabNameZh).toBe('火焰');
    expect(parsed.triggeredByItems[0]!.trigger).toBe(1);
  });

  it('当触发类型或训练师类型越界时应拒绝', () => {
    expect(() =>
      spellRelatedSchema.parse({
        triggeredByItems: [{ ...ITEM_REF, trigger: 7 }],
        taughtByItems: [],
        taughtBySpells: [],
        teaches: [],
        triggers: [],
        triggeredBy: [],
        castByNpcs: [],
        taughtByTrainers: [],
        talent: null,
      }),
    ).toThrow();
    expect(() => trainerNpcSchema.parse({ ...TRAINER, trainerType: 4 })).toThrow();
  });

  it('当 NPC 非训练师时应允许 trainerType 为 null 与空列表', () => {
    expect(
      npcTrainsSchema.parse({ trainerType: null, requirement: 0, greetingZh: '', spells: [] }),
    ).toEqual({
      trainerType: null,
      requirement: 0,
      greetingZh: '',
      spells: [],
    });
  });

  it('当训练师法术行完整时应补需求默认值', () => {
    const parsed = npcTrainsSchema.parse({
      trainerType: 2,
      requirement: 0,
      greetingZh: '你好，裁缝。',
      spells: [
        {
          ...SPELL_REF,
          skillLineId: 197,
          cost: 50,
          reqSkillId: 197,
          reqSkillValue: 1,
          reqLevel: 5,
          reqAbilities: [],
        },
      ],
    });
    expect(parsed.spells[0]!.icon).toBe('');
    expect(parsed.spells[0]!.nameEn).toBe('');
  });
});

describe('recipeSchema / itemRecipesSchema / itemSpellsSchema', () => {
  it('当配方带材料与门槛时应接受，材料超过 8 个应拒绝', () => {
    const recipe = {
      ...SPELL_REF,
      skillLineId: 197,
      skillLineNameZh: '裁缝',
      reqSkillValue: 1,
      productItemId: 2578,
      productCount: 1,
      orangeLevel: 1,
      yellowLevel: 18,
      greenLevel: 35,
      grayLevel: 60,
      reagents: [{ itemId: 2589, nameZh: '亚麻布卷', count: 1, icon: 'inv_misc_fabric_linen_01' }],
    };
    expect(recipeSchema.parse(recipe).reagents[0]!.icon).toBe('inv_misc_fabric_linen_01');
    const tooMany = Array.from({ length: 9 }, () => recipe.reagents[0]!);
    expect(() => recipeSchema.parse({ ...recipe, reagents: tooMany })).toThrow();
    expect(() => itemRecipesSchema.parse({ craftedBy: [], reagentFor: [recipe] })).not.toThrow();
  });

  it('当物品法术槽引用不存在的法术时应允许 null', () => {
    const parsed = itemSpellsSchema.parse({
      casts: [
        { trigger: 0, spell: null },
        { trigger: 6, spell: SPELL_REF },
      ],
      teaches: [SPELL_REF],
    });
    expect(parsed.casts[0]!.spell).toBeNull();
    expect(parsed.teaches).toHaveLength(1);
    expect(() =>
      itemSpellsSchema.parse({
        casts: [{ trigger: 6, spell: SPELL_REF }],
        teaches: Array(6).fill(SPELL_REF),
      }),
    ).toThrow();
  });
});

describe('mountListQuerySchema / mountSummarySchema', () => {
  it('当入参为空时应套用默认排序，非法坐骑类型应拒绝', () => {
    expect(mountListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
    expect(mountListQuerySchema.parse({ mountType: 'flying', side: 'horde' }).mountType).toBe(
      'flying',
    );
    expect(() => mountListQuerySchema.parse({ mountType: 'swimming' })).toThrow();
    expect(() => mountListQuerySchema.parse({ side: 'neutral' })).toThrow();
  });

  it('当传入 sourceType 时应解析，未知来源分组应拒绝', () => {
    expect(mountListQuerySchema.parse({ sourceType: 'achievement' }).sourceType).toBe(
      'achievement',
    );
    expect(() => mountListQuerySchema.parse({ sourceType: 'mail' })).toThrow();
  });

  it('当坐骑无缰绳物品或无生物时应允许 null 并补默认值', () => {
    const parsed = mountSummarySchema.parse({
      spellId: 458,
      nameZh: '棕色马驹',
      mountType: 'ground',
      speedGround: 60,
      speedFlying: 0,
      sourceMask: 2,
      side: 'alliance',
      itemId: null,
      creatureId: 4369,
      cuFlags: 0,
    });
    expect(parsed.itemNameZh).toBe('');
    expect(parsed.itemQuality).toBe(-1);
    expect(parsed.creatureNameZh).toBe('');
    expect(parsed.nameEn).toBe('');
  });

  it('当坐骑类型不在枚举内时应拒绝', () => {
    expect(() =>
      mountSummarySchema.parse({
        spellId: 458,
        nameZh: '棕色马驹',
        mountType: 'ground-fast',
        speedGround: 60,
        speedFlying: 0,
        sourceMask: 0,
        side: 'both',
        itemId: null,
        creatureId: null,
        cuFlags: 0,
      }),
    ).toThrow();
  });
});
