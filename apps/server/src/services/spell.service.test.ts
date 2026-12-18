import type { SpellsTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  itemRecipesSchema,
  itemSpellsSchema,
  npcTrainsSchema,
  spellDetailSchema,
  spellRelatedSchema,
  type RecipeReagent,
  type SpellNpcRef,
  type SpellRef,
} from '@acore-wowdb/shared';
import type { Selectable } from 'kysely';
import { describe, expect, it } from 'vitest';

import type {
  ItemSpellRelationRow,
  NpcTrainRow,
  RecipeRow,
  SpellDetailParts,
  SpellItemRefBase,
  SpellRelatedParts,
  SpellRefRow,
  SpellTalentInfo,
  SpellTrainerRow,
} from '../repositories/spell.repo.js';
import {
  assembleItemRecipes,
  assembleItemSpells,
  assembleNpcTrains,
  assembleSpellDetail,
  assembleSpellRelated,
} from './spell.service.js';

function makeSpellRow(overrides: Partial<Selectable<SpellsTable>> = {}): Selectable<SpellsTable> {
  return {
    id: 116,
    name_zh: '寒冰箭',
    name_en: 'Frostbolt',
    rank_zh: '等级 1',
    description_raw_zh: '造成 $s1 点冰霜伤害。',
    description_parsed_zh: '造成 100 点冰霜伤害。',
    aura_parsed_zh: '',
    icon: 'spell_frost_frostbolt02',
    category_type: 1,
    school_mask: 16,
    mechanic: 0,
    dispel_type: 0,
    spell_level: 4,
    class_mask: 128,
    skill_line_id: 3,
    cast_time_ms: 1500,
    cooldown_ms: 0,
    duration_ms: 0,
    range_max: 30,
    is_mount: false,
    cu_flags: 0,
    detail_json: {},
    ...overrides,
  };
}

function makeSpellRef(id: number, overrides: Partial<SpellRef> = {}): SpellRef {
  return {
    id,
    nameZh: `法术 ${id}`,
    nameEn: `Spell ${id}`,
    rankZh: '',
    icon: `icon_${id}`,
    categoryType: 0,
    schoolMask: 16,
    spellLevel: 10,
    ...overrides,
  };
}

function makeItemRef(id: number, quality = 2): SpellItemRefBase {
  return {
    id,
    nameZh: `物品 ${id}`,
    nameEn: `Item ${id}`,
    icon: `icon_${id}`,
    quality,
  };
}

function makeNpcRef(id: number): SpellNpcRef {
  return {
    id,
    nameZh: `NPC ${id}`,
    nameEn: `NPC ${id}`,
    subNameZh: '',
    minLevel: 10,
    maxLevel: 10,
    rankType: 0,
  };
}

const DETAIL_WITH_EFFECT = {
  powerType: 0,
  powerCost: 30,
  range: { minHostile: 0, maxHostile: 30, maxFriend: 30, flags: 0, nameZh: '中距离' },
  effects: [
    {
      index: 1,
      effect: 2,
      aura: 0,
      mechanic: 0,
      min: 100,
      max: 120,
      baseMin: 100,
      baseMax: 120,
      perLevel: 0,
      ticks: 0,
      radiusYards: 0,
      auraPeriodMs: 0,
      amplitude: 0,
      chainTargets: 0,
      itemId: 0,
      creatureId: 500,
      miscValue: 500,
      miscValueB: 0,
      triggerSpellId: 123,
      pointsPerCombo: 0,
      bonusCoefficient: 0,
    },
  ],
  reagents: [
    { itemId: 900, count: 1 },
    { itemId: 901, count: 2 },
  ],
};

describe('assembleSpellDetail', () => {
  it('当效果引用物品 / 生物 / 触发法术且材料引用物品时应联表补齐并在缺失时回落 null 与空名', () => {
    const parts: SpellDetailParts = {
      row: makeSpellRow({
        detail_json: {
          ...DETAIL_WITH_EFFECT,
          effects: [
            { ...DETAIL_WITH_EFFECT.effects[0], itemId: 800 },
            { ...DETAIL_WITH_EFFECT.effects[0], itemId: 0, creatureId: 0, triggerSpellId: 0 },
          ],
        },
      }),
      trainingCost: 100,
      itemRefs: new Map([
        [800, makeItemRef(800, 4)],
        [900, makeItemRef(900, 1)],
      ]),
      npcRefs: new Map([[500, makeNpcRef(500)]]),
      spellRefs: new Map([[123, makeSpellRef(123)]]),
    };

    const detail = assembleSpellDetail(parts);
    expect(() => spellDetailSchema.parse(detail)).not.toThrow();

    expect(detail).toMatchObject({
      id: 116,
      nameZh: '寒冰箭',
      trainingCost: 100,
      descriptionRawZh: '造成 $s1 点冰霜伤害。',
      descriptionParsedZh: '造成 100 点冰霜伤害。',
      auraParsedZh: '',
    });
    expect(detail.effects[0]).toMatchObject({
      item: { id: 800, nameZh: '物品 800', quality: 4 },
      creature: { id: 500, nameZh: 'NPC 500', nameEn: 'NPC 500' },
      triggerSpell: { id: 123, nameZh: '法术 123' },
    });
    expect(detail.effects[1]).toMatchObject({ item: null, creature: null, triggerSpell: null });
    expect(detail.reagents).toEqual([
      {
        itemId: 900,
        count: 1,
        nameZh: '物品 900',
        nameEn: 'Item 900',
        icon: 'icon_900',
        quality: 1,
      },
      { itemId: 901, count: 2, nameZh: '', nameEn: '', icon: '', quality: -1 },
    ]);
  });

  it('当法术无描述且非训练师时可训练费用为 null 且文本回落空串', () => {
    const parts: SpellDetailParts = {
      row: makeSpellRow({
        description_raw_zh: null,
        description_parsed_zh: null,
        aura_parsed_zh: null,
        cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
      }),
      trainingCost: null,
      itemRefs: new Map(),
      npcRefs: new Map(),
      spellRefs: new Map(),
    };

    const detail = assembleSpellDetail(parts);
    expect(() => spellDetailSchema.parse(detail)).not.toThrow();
    expect(detail).toMatchObject({
      trainingCost: null,
      descriptionRawZh: '',
      descriptionParsedZh: '',
      auraParsedZh: '',
      cuFlags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
      effects: [],
      reagents: [],
    });
  });
});

function makeRelatedParts(overrides: Partial<SpellRelatedParts> = {}): SpellRelatedParts {
  const itemRefs = new Map<number, SpellItemRefBase>([
    [10, makeItemRef(10)],
    [20, makeItemRef(20, 3)],
  ]);
  const npcRefs = new Map<number, SpellNpcRef>([[40, makeNpcRef(40)]]);
  const spellRefs = new Map<number, SpellRef>([
    [30, makeSpellRef(30, { nameZh: '冰霜天赋', nameEn: 'Frost Talent' })],
    [31, makeSpellRef(31)],
    [50, makeSpellRef(50)],
    [60, makeSpellRef(60)],
  ]);
  const trainers: SpellTrainerRow[] = [
    {
      creature_id: 5001,
      trainer_type: 2,
      spell_cost: 4500,
      req_skill_id: 0,
      req_skill_value: 0,
      req_level: 0,
      req_abilities_json: [101, 102],
      npc_name_zh: '训练师',
      npc_name_en: 'Trainer',
      npc_sub_name_zh: '专业训练师',
      npc_min_level: 10,
      npc_max_level: 10,
      npc_rank_type: 0,
    },
  ];
  const talent: SpellTalentInfo = {
    talentId: 7,
    tabId: 2,
    tier: 3,
    column: 4,
    rankSpellIds: [30, 301],
    tabNameZh: '冰霜',
    tabNameEn: '',
  };
  return {
    ownRelations: [
      { relation_type: 'item_trigger', ref_id: 10, extra_json: { trigger: 1 } },
      { relation_type: 'item_trigger', ref_id: 10, extra_json: { trigger: 1 } },
      { relation_type: 'item_trigger', ref_id: 999, extra_json: { trigger: 0 } },
      { relation_type: 'item_teach', ref_id: 20, extra_json: null },
      { relation_type: 'trigger', ref_id: 30, extra_json: null },
      { relation_type: 'teach', ref_id: 31, extra_json: null },
      { relation_type: 'npc_cast', ref_id: 40, extra_json: null },
      { relation_type: 'talent', ref_id: 7, extra_json: { rank: 1 } },
    ],
    inverseRelations: [
      { spell_id: 50, relation_type: 'teach' },
      { spell_id: 60, relation_type: 'trigger' },
    ],
    itemRefs,
    npcRefs,
    spellRefs,
    trainers,
    talent,
    ...overrides,
  };
}

describe('assembleSpellRelated', () => {
  it('当存在正反向关系、训练师与天赋时应逐类去重补齐并输出合法契约', () => {
    const related = assembleSpellRelated(makeRelatedParts());
    expect(() => spellRelatedSchema.parse(related)).not.toThrow();

    expect(related.triggeredByItems).toEqual([{ ...makeItemRef(10), trigger: 1 }]);
    expect(related.taughtByItems).toEqual([{ ...makeItemRef(20, 3), trigger: 6 }]);
    expect(related.taughtBySpells).toEqual([makeSpellRef(50)]);
    expect(related.teaches).toEqual([makeSpellRef(31)]);
    expect(related.triggers).toEqual([
      makeSpellRef(30, { nameZh: '冰霜天赋', nameEn: 'Frost Talent' }),
    ]);
    expect(related.triggeredBy).toEqual([makeSpellRef(60)]);
    expect(related.castByNpcs).toEqual([makeNpcRef(40)]);
    expect(related.taughtByTrainers).toEqual([
      {
        id: 5001,
        nameZh: '训练师',
        nameEn: 'Trainer',
        subNameZh: '专业训练师',
        minLevel: 10,
        maxLevel: 10,
        rankType: 0,
        trainerType: 2,
        cost: 4500,
        reqSkillId: 0,
        reqSkillValue: 0,
        reqLevel: 0,
        reqAbilities: [101, 102],
      },
    ]);
    expect(related.talent).toEqual({
      talentId: 7,
      nameZh: '冰霜天赋',
      nameEn: 'Frost Talent',
      tabId: 2,
      tabNameZh: '冰霜',
      tabNameEn: '',
      tier: 3,
      column: 4,
      maxRank: 2,
    });
  });

  it('当无任何关系且无天赋时应返回各空列表与 talent=null', () => {
    const related = assembleSpellRelated({
      ownRelations: [],
      inverseRelations: [],
      itemRefs: new Map(),
      npcRefs: new Map(),
      spellRefs: new Map(),
      trainers: [],
      talent: null,
    });
    expect(() => spellRelatedSchema.parse(related)).not.toThrow();
    expect(related).toEqual({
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
  });

  it('当 item_trigger 的 extra_json 为非对象时 trigger 应回落为 0', () => {
    const related = assembleSpellRelated(
      makeRelatedParts({
        ownRelations: [{ relation_type: 'item_trigger', ref_id: 10, extra_json: 'not json' }],
      }),
    );
    expect(related.triggeredByItems).toEqual([{ ...makeItemRef(10), trigger: 0 }]);
  });
});

function makeNpcTrainRow(overrides: Partial<NpcTrainRow> = {}): NpcTrainRow {
  return {
    id: 116,
    name_zh: '寒冰箭',
    name_en: 'Frostbolt',
    rank_zh: '等级 1',
    icon: 'spell_frost_frostbolt02',
    category_type: 1,
    school_mask: 16,
    spell_level: 4,
    skill_line_id: 3,
    trainer_type: 2,
    requirement: 0,
    greeting_zh: '你好，冒险者。',
    spell_cost: 900,
    req_skill_id: 0,
    req_skill_value: 0,
    req_level: 0,
    req_abilities_json: '[101,102]',
    ...overrides,
  };
}

describe('assembleNpcTrains', () => {
  it('当训练师有多条法术行时应取首行的 trainerType / greeting 并逐行映射法术', () => {
    const trains = assembleNpcTrains([
      makeNpcTrainRow(),
      makeNpcTrainRow({ id: 205, name_zh: '寒冰箭', rank_zh: '等级 2', req_abilities_json: null }),
    ]);
    expect(() => npcTrainsSchema.parse(trains)).not.toThrow();

    expect(trains).toMatchObject({
      trainerType: 2,
      requirement: 0,
      greetingZh: '你好，冒险者。',
    });
    expect(trains.spells).toHaveLength(2);
    expect(trains.spells[0]).toEqual({
      ...makeSpellRef(116, {
        nameZh: '寒冰箭',
        nameEn: 'Frostbolt',
        rankZh: '等级 1',
        icon: 'spell_frost_frostbolt02',
        categoryType: 1,
        spellLevel: 4,
      }),
      skillLineId: 3,
      cost: 900,
      reqSkillId: 0,
      reqSkillValue: 0,
      reqLevel: 0,
      reqAbilities: [101, 102],
    });
    expect(trains.spells[1]?.reqAbilities).toEqual([]);
  });

  it('当 NPC 不是训练师时应返回 trainerType=null 与空法术列表', () => {
    expect(assembleNpcTrains([])).toEqual({
      trainerType: null,
      requirement: 0,
      greetingZh: '',
      spells: [],
    });
  });
});

function makeRecipeRow(overrides: Partial<RecipeRow> = {}): RecipeRow {
  return {
    id: 2366,
    name_zh: '熔炼青铜',
    name_en: 'Smelt Bronze',
    rank_zh: '',
    icon: '',
    category_type: 3,
    school_mask: 1,
    spell_level: 5,
    skill_line_id: 186,
    skill_line_name_zh: '炼金术',
    skill_line_name_en: null,
    product_item_id: 2841,
    product_count: 2,
    req_skill_value: 1,
    orange_level: 1,
    yellow_level: 25,
    green_level: 45,
    gray_level: 65,
    ...overrides,
  };
}

describe('assembleItemRecipes', () => {
  it('当物品可被制作且作为材料时应分别输出带材料与不带材料的配方引用', () => {
    const reagents: RecipeReagent[] = [
      {
        itemId: 2840,
        nameZh: '铜锭',
        nameEn: 'Copper Bar',
        icon: 'inv_ingot_02',
        quality: 1,
        count: 1,
      },
      {
        itemId: 3576,
        nameZh: '劣质石头',
        nameEn: 'Rough Stone',
        icon: 'inv_stone_01',
        quality: 0,
        count: 2,
      },
    ];
    const result = assembleItemRecipes(
      [makeRecipeRow()],
      [makeRecipeRow({ id: 2658, skill_line_name_zh: null })],
      new Map([[2366, reagents]]),
    );
    expect(() => itemRecipesSchema.parse(result)).not.toThrow();

    expect(result.craftedBy).toHaveLength(1);
    expect(result.craftedBy[0]).toMatchObject({
      id: 2366,
      nameZh: '熔炼青铜',
      skillLineId: 186,
      skillLineNameZh: '炼金术',
      skillLineNameEn: '',
      reqSkillValue: 1,
      productItemId: 2841,
      productCount: 2,
      orangeLevel: 1,
      yellowLevel: 25,
      greenLevel: 45,
      grayLevel: 65,
    });
    expect(result.craftedBy[0]?.reagents).toEqual(reagents);
    expect(result.reagentFor).toHaveLength(1);
    expect(result.reagentFor[0]).toMatchObject({
      id: 2658,
      skillLineNameZh: '',
      productItemId: 2841,
    });
    expect('reagents' in (result.reagentFor[0] ?? {})).toBe(false);
  });

  it('当无配方时应返回空列表', () => {
    expect(assembleItemRecipes([], [], new Map())).toEqual({ craftedBy: [], reagentFor: [] });
  });
});

describe('assembleItemSpells', () => {
  const spellRow: SpellRefRow = {
    id: 116,
    name_zh: '寒冰箭',
    name_en: 'Frostbolt',
    rank_zh: '等级 1',
    icon: 'spell_frost_frostbolt02',
    category_type: 1,
    school_mask: 16,
    spell_level: 4,
  };
  const spellRef = makeSpellRef(116, {
    nameZh: '寒冰箭',
    nameEn: 'Frostbolt',
    rankZh: '等级 1',
    icon: 'spell_frost_frostbolt02',
    categoryType: 1,
    spellLevel: 4,
  });

  it('当物品有施放与教会法术时应按关系类型拆分并回填槽位触发类型', () => {
    const rows: ItemSpellRelationRow[] = [
      { relation_type: 'item_trigger', extra_json: { trigger: 1 }, spell: spellRow },
      { relation_type: 'item_trigger', extra_json: { trigger: 0 }, spell: null },
      { relation_type: 'item_teach', extra_json: null, spell: spellRow },
    ];

    const result = assembleItemSpells(rows);
    expect(() => itemSpellsSchema.parse(result)).not.toThrow();
    expect(result.casts).toEqual([
      { trigger: 1, spell: spellRef },
      { trigger: 0, spell: null },
    ]);
    expect(result.teaches).toEqual([spellRef]);
  });

  it('当无任何法术关系时应返回空列表', () => {
    expect(assembleItemSpells([])).toEqual({ casts: [], teaches: [] });
  });
});
