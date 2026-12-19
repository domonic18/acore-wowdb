import {
  itemSpellsSchema,
  npcTrainsSchema,
  spellRelatedSchema,
  type SpellNpcRef,
  type SpellRef,
} from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import type { SpellItemRefBase, SpellRefRow } from './spell.repo.js';
import {
  assembleItemSpells,
  assembleNpcTrains,
  assembleSpellRelated,
  type ItemSpellRelationRow,
  type NpcTrainRow,
  type SpellRelatedParts,
  type SpellTalentInfo,
  type SpellTrainerRow,
} from './spell-relation.repo.js';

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
