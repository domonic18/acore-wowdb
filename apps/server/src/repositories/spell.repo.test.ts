import type { SpellsTable } from '@acore-wowdb/db';
import type { Selectable } from 'kysely';
import { describe, expect, it } from 'vitest';

import { parsePositiveIdList } from './sql-helpers.js';
import {
  parseSpellDetail,
  toMountSummary,
  toSpellRef,
  toSpellSummary,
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

describe('toMountSummary', () => {
  const baseMountRow = {
    spell_id: 33388,
    name_zh: '棕色驭风者',
    name_en: 'Brown Wind Rider',
    icon: 'ability_mount_ridinghorse',
    mount_type: 'flying' as const,
    source_mask: 0,
    speed_ground: 0,
    speed_flying: 280,
    cu_flags: 0,
    item_id: 14242,
    item_name_zh: '棕色驭风者缰绳',
    item_name_en: 'Brown Wind Rider Reins',
    item_quality: 4,
    item_race_mask: 0,
    creature_id: 1234,
    creature_name_zh: '棕色驭风者',
  };

  it('当缰绳物品种族掩码为 0 时应按双方皆可展示并映射物品与生物字段', () => {
    expect(toMountSummary(baseMountRow)).toEqual({
      spellId: 33388,
      nameZh: '棕色驭风者',
      nameEn: 'Brown Wind Rider',
      icon: 'ability_mount_ridinghorse',
      mountType: 'flying',
      speedGround: 0,
      speedFlying: 280,
      sourceMask: 0,
      side: 'both',
      itemId: 14242,
      itemNameZh: '棕色驭风者缰绳',
      itemNameEn: 'Brown Wind Rider Reins',
      itemQuality: 4,
      creatureId: 1234,
      creatureNameZh: '棕色驭风者',
      cuFlags: 0,
    });
  });

  it.each([
    { raceMask: 1, side: 'alliance' },
    { raceMask: 2, side: 'horde' },
    { raceMask: 3, side: 'both' },
  ] as const)('当缰绳物品种族掩码为 $raceMask 时应映射 side=$side', ({ raceMask, side }) => {
    expect(toMountSummary({ ...baseMountRow, item_race_mask: raceMask }).side).toBe(side);
  });

  it('当坐骑无缰绳物品时应把 side 回落为 both 且物品字段取默认值', () => {
    expect(
      toMountSummary({
        ...baseMountRow,
        item_id: null,
        item_name_zh: null,
        item_name_en: null,
        item_quality: null,
        item_race_mask: null,
        creature_id: null,
        creature_name_zh: null,
      }),
    ).toMatchObject({
      side: 'both',
      itemId: null,
      itemNameZh: '',
      itemNameEn: '',
      itemQuality: -1,
      creatureId: null,
      creatureNameZh: '',
    });
  });
});
