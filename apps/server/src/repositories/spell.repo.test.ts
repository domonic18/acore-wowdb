import type { SpellsTable } from '@acore-wowdb/db';
import { CU_FLAGS, spellDetailSchema, type SpellNpcRef, type SpellRef } from '@acore-wowdb/shared';
import type { Selectable } from 'kysely';
import { describe, expect, it } from 'vitest';

import { parsePositiveIdList } from './sql-helpers.js';
import {
  assembleSpellDetail,
  parseSpellDetail,
  toSpellRef,
  toSpellSummary,
  type SpellItemRefBase,
  type SpellRefRow,
} from './spell.repo.js';

function makeSpellRow(overrides: Partial<Selectable<SpellsTable>> = {}): Selectable<SpellsTable> {
  return {
    id: 116,
    name_zh: '寒冰箭',
    name_en: 'Frostbolt',
    rank_zh: '等级 1',
    description_raw_zh: '造成 $s1 点冰霜伤害。',
    description_parsed_zh: '造成 20 点冰霜伤害。',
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

function makeRefRow(overrides: Partial<SpellRefRow> = {}): SpellRefRow {
  return {
    id: 116,
    name_zh: '寒冰箭',
    name_en: 'Frostbolt',
    rank_zh: '等级 1',
    icon: 'spell_frost_frostbolt02',
    category_type: 1,
    school_mask: 16,
    spell_level: 4,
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

describe('parsePositiveIdList', () => {
  it.each([
    ['数字数组且全部为正整数时', [1, 2, 3], [1, 2, 3]],
    ['JSON 字符串数组时', '[4,5]', [4, 5]],
    ['含 0 / 负数 / 小数 / 字符串时应过滤掉非法项', [0, -1, 1.5, '2', 7], [7]],
    ['null 时', null, []],
    ['非法 JSON 字符串时', '[not json', []],
    ['非数组 JSON 时', '{"a":1}', []],
  ])('当输入为%s时应返回正整数列表 %j', (_case, raw, expected) => {
    expect(parsePositiveIdList(raw)).toEqual(expected);
  });
});

describe('toSpellRef', () => {
  it('当数据库行齐全时应映射为 camelCase 引用', () => {
    expect(toSpellRef(makeRefRow())).toEqual({
      id: 116,
      nameZh: '寒冰箭',
      nameEn: 'Frostbolt',
      rankZh: '等级 1',
      icon: 'spell_frost_frostbolt02',
      categoryType: 1,
      schoolMask: 16,
      spellLevel: 4,
    });
  });
});

describe('toSpellSummary', () => {
  it('当行 is_mount 为 true 且传入训练费用时应映射 isMount=true 与 trainingCost', () => {
    const summary = toSpellSummary(
      makeSpellRow({ id: 33388, is_mount: true, category_type: 8 }),
      9000,
    );

    expect(summary).toMatchObject({
      id: 33388,
      nameZh: '寒冰箭',
      rankZh: '等级 1',
      mechanic: 0,
      dispelType: 0,
      classMask: 128,
      skillLineId: 3,
      castTimeMs: 1500,
      cooldownMs: 0,
      durationMs: 0,
      isMount: true,
      trainingCost: 9000,
      cuFlags: 0,
    });
  });

  it('当行 is_mount 为 false 且未传费用时应映射 isMount=false 与 trainingCost=null', () => {
    expect(toSpellSummary(makeSpellRow(), null)).toMatchObject({
      isMount: false,
      trainingCost: null,
    });
  });
});

describe('parseSpellDetail', () => {
  it('当 detail_json 为 JSON 字符串时应解析并补齐默认值', () => {
    const detail = parseSpellDetail(
      makeSpellRow({ detail_json: JSON.stringify({ powerType: 0, powerCost: 25 }) }),
    );

    expect(detail.powerCost).toBe(25);
    expect(detail.range).toBeNull();
    expect(detail.effects).toEqual([]);
    expect(detail.reagents).toEqual([]);
    expect(detail.passive).toBe(false);
  });

  it('当 detail_json 为对象时应保留其中的效果与施法材料', () => {
    const detail = parseSpellDetail(
      makeSpellRow({
        detail_json: {
          powerCost: 30,
          reagents: [{ itemId: 805, count: 1 }],
          effects: [
            {
              index: 1,
              effect: 6,
              aura: 3,
              mechanic: 0,
              min: 10,
              max: 10,
              baseMin: 10,
              baseMax: 10,
              perLevel: 0,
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
              bonusCoefficient: 0,
            },
          ],
        },
      }),
    );

    expect(detail.powerCost).toBe(30);
    expect(detail.reagents).toEqual([{ itemId: 805, count: 1 }]);
    expect(detail.effects).toHaveLength(1);
    expect(detail.effects[0]).toMatchObject({ index: 1, effect: 6, aura: 3 });
  });
});

describe('assembleSpellDetail', () => {
  it('当效果引用物品 / 生物 / 触发法术且材料引用物品时应联表补齐并在缺失时回落 null 与空名', () => {
    const parts = {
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
      descriptionParsedZh: '造成 20 点冰霜伤害。',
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
    const parts = {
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
