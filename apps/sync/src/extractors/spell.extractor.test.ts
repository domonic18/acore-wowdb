import { describe, expect, it } from 'vitest';

import { encodeWdbc, type WdbcCellInput } from '../../tests/helpers/wdbc-builder.js';
import { InMemoryDbcSource, openDbcBuffer } from './dbc/dbc-source.js';
import {
  GLYPH_PROPERTIES_LAYOUT,
  SKILL_LINE_ABILITY_FIELDS,
  SKILL_LINE_ABILITY_LAYOUT,
  SKILL_LINE_CATEGORY_FIELDS,
  SKILL_LINE_CATEGORY_LAYOUT,
  SKILL_LINE_FIELDS,
  SKILL_LINE_LAYOUT,
  SPELL_CAST_TIMES_LAYOUT,
  SPELL_DESCRIPTION_VARIABLES_FIELDS,
  SPELL_DESCRIPTION_VARIABLES_LAYOUT,
  SPELL_DIFFICULTY_FIELDS,
  SPELL_DIFFICULTY_LAYOUT,
  SPELL_DISPEL_TYPE_FIELDS,
  SPELL_DISPEL_TYPE_LAYOUT,
  SPELL_DURATION_LAYOUT,
  SPELL_FIELDS,
  SPELL_ICON_LAYOUT,
  SPELL_LAYOUT,
  SPELL_MECHANIC_FIELDS,
  SPELL_MECHANIC_LAYOUT,
  SPELL_RADIUS_FIELDS,
  SPELL_RADIUS_LAYOUT,
  SPELL_RANGE_FIELDS,
  SPELL_RANGE_LAYOUT,
  TALENT_FIELDS,
  TALENT_LAYOUT,
  TALENT_TAB_FIELDS,
  TALENT_TAB_LAYOUT,
  type DbcLayout,
} from './dbc/layouts.js';
import { extractSpellDbcTables, parseSpellDbcTables } from './spell.extractor.js';

type CellMap = Readonly<Record<number, WdbcCellInput>>;

/** 稀疏行：未声明列补 0，避免手写 234 列 */
function sparseRow(layout: DbcLayout, cells: CellMap): WdbcCellInput[] {
  return Array.from({ length: layout.fieldCount }, (_, index) => cells[index] ?? 0);
}

/** 效果 / 材料槽位按 `*_1` 常量 + (slot - 1) 步进取列 */
const F = SPELL_FIELDS;
const at = (field: number, slot: number): number => field + slot - 1;

const FIREBALL: CellMap = {
  [F.ID]: 133,
  [F.CATEGORY]: 113,
  [F.DISPEL_TYPE]: 1,
  [F.MECHANIC]: 0,
  [F.ATTRIBUTES]: 0x100000,
  [F.ATTRIBUTES_EX]: 0x80,
  [F.CASTING_TIME_INDEX]: 14,
  [F.PROC_CHANCE]: 101,
  [F.BASE_LEVEL]: 1,
  [F.SPELL_LEVEL]: 1,
  [F.DURATION_INDEX]: 4,
  [F.POWER_TYPE]: 0,
  [F.MANA_COST_PCT]: 8,
  [F.RANGE_INDEX]: 7,
  [F.EFFECT_1]: 2,
  [F.EFFECT_DIE_SIDES_1]: { int32: 9 },
  [F.EFFECT_REAL_POINTS_PER_LEVEL_1]: { float: 0 },
  [F.EFFECT_BASE_POINTS_1]: { int32: 13 },
  [F.EFFECT_AMPLITUDE_1]: { float: 0 },
  [F.EFFECT_BONUS_COEFFICIENT_1]: { float: 0.1 },
  [at(F.EFFECT_1, 2)]: 6,
  [at(F.EFFECT_DIE_SIDES_1, 2)]: { int32: 1 },
  [at(F.EFFECT_BASE_POINTS_1, 2)]: { int32: 2 },
  [at(F.EFFECT_AURA_1, 2)]: 3,
  [at(F.EFFECT_AURA_PERIOD_1, 2)]: 2000,
  [at(F.EFFECT_AMPLITUDE_1, 2)]: { float: 1.5 },
  [at(F.EFFECT_TRIGGER_SPELL_1, 2)]: 133,
  [at(F.EFFECT_POINTS_PER_COMBO_1, 2)]: { float: 4.5 },
  [F.SPELL_ICON_ID]: 16,
  [F.NAME_ZH_CN]: '火球术',
  [F.NAME_SUBTEXT_ZH_CN]: '等级 1',
  [F.DESCRIPTION_ZH_CN]:
    '发射一枚火球攻击目标，对其造成$s1点火焰伤害，并在$d内造成额外的$o2点火焰伤害。',
  [F.AURA_DESCRIPTION_ZH_CN]: '每$s2点伤害。',
  [F.START_RECOVERY_CATEGORY]: 133,
  [F.START_RECOVERY_TIME]: 1500,
  [F.MAX_TARGETS]: 1,
  [F.STACK_AMOUNT]: 3,
  [F.SCHOOL_MASK]: 4,
};

const CREATE_CLOTH: CellMap = {
  [F.ID]: 5699,
  [F.NAME_ZH_CN]: '制造魔法布衣',
  [F.CATEGORY]: 11,
  [F.EFFECT_1]: 24,
  [F.EFFECT_ITEM_TYPE_1]: 4337,
  [F.EFFECT_BASE_POINTS_1]: { int32: 0 },
  [F.EFFECT_DIE_SIDES_1]: { int32: 1 },
  [F.EFFECT_MISC_VALUE_1]: { int32: 197 },
  [F.REAGENT_1]: 2320,
  [F.REAGENT_COUNT_1]: 3,
  [at(F.REAGENT_1, 3)]: 4371,
};

const FILES: Readonly<Record<string, Buffer>> = {
  Spell: encodeWdbc([sparseRow(SPELL_LAYOUT, FIREBALL), sparseRow(SPELL_LAYOUT, CREATE_CLOTH)]),
  SpellIcon: encodeWdbc([
    [16, 'Interface\\Icons\\Spell_Fire_FlameBolt'],
    [17, 'Interface\\Icons\\INV_Misc_QuestionMark'],
  ]),
  SpellCastTimes: encodeWdbc([
    [14, { int32: 1500 }, { int32: 0 }, { int32: 0 }],
    [1, { int32: 0 }, { int32: 0 }, { int32: 0 }],
  ]),
  SpellDuration: encodeWdbc([[4, { int32: 4000 }, { int32: 0 }, { int32: 4000 }]]),
  SpellRadius: encodeWdbc([
    sparseRow(SPELL_RADIUS_LAYOUT, {
      [SPELL_RADIUS_FIELDS.ID]: 28,
      [SPELL_RADIUS_FIELDS.RADIUS]: { float: 10 },
      [SPELL_RADIUS_FIELDS.RADIUS_MAX]: { float: 10 },
    }),
  ]),
  SpellRange: encodeWdbc([
    sparseRow(SPELL_RANGE_LAYOUT, {
      [SPELL_RANGE_FIELDS.ID]: 7,
      [SPELL_RANGE_FIELDS.RANGE_MAX_1]: { float: 35 },
      [SPELL_RANGE_FIELDS.RANGE_MAX_2]: { float: 35 },
      [SPELL_RANGE_FIELDS.DISPLAY_NAME_ZH_CN]: '中远程',
      [SPELL_RANGE_FIELDS.DISPLAY_NAME_SHORT_ZH_CN]: '35码',
    }),
  ]),
  SpellMechanic: encodeWdbc([
    sparseRow(SPELL_MECHANIC_LAYOUT, {
      [SPELL_MECHANIC_FIELDS.ID]: 1,
      [SPELL_MECHANIC_FIELDS.NAME_ZH_CN]: '昏迷',
    }),
  ]),
  SpellDispelType: encodeWdbc([
    sparseRow(SPELL_DISPEL_TYPE_LAYOUT, {
      [SPELL_DISPEL_TYPE_FIELDS.ID]: 1,
      [SPELL_DISPEL_TYPE_FIELDS.NAME_ZH_CN]: '魔法',
      [SPELL_DISPEL_TYPE_FIELDS.MASK]: 2,
      [SPELL_DISPEL_TYPE_FIELDS.INTERNAL_NAME]: 'Magic',
    }),
  ]),
  SpellDifficulty: encodeWdbc([
    sparseRow(SPELL_DIFFICULTY_LAYOUT, {
      [SPELL_DIFFICULTY_FIELDS.ID]: 1,
      [SPELL_DIFFICULTY_FIELDS.DIFFICULTY_SPELL_ID_1]: 133,
    }),
  ]),
  SpellDescriptionVariables: encodeWdbc([
    sparseRow(SPELL_DESCRIPTION_VARIABLES_LAYOUT, {
      [SPELL_DESCRIPTION_VARIABLES_FIELDS.ID]: 30,
      [SPELL_DESCRIPTION_VARIABLES_FIELDS.VARIABLES]: '$total=${$m1*5}',
    }),
    sparseRow(SPELL_DESCRIPTION_VARIABLES_LAYOUT, {
      [SPELL_DESCRIPTION_VARIABLES_FIELDS.ID]: 31,
    }),
  ]),
  SkillLine: encodeWdbc([
    sparseRow(SKILL_LINE_LAYOUT, {
      [SKILL_LINE_FIELDS.ID]: 197,
      [SKILL_LINE_FIELDS.CATEGORY_ID]: { int32: 11 },
      [SKILL_LINE_FIELDS.DISPLAY_NAME_ZH_CN]: '裁缝',
      [SKILL_LINE_FIELDS.SPELL_ICON_ID]: 136245,
    }),
  ]),
  SkillLineCategory: encodeWdbc([
    sparseRow(SKILL_LINE_CATEGORY_LAYOUT, {
      [SKILL_LINE_CATEGORY_FIELDS.ID]: 11,
      [SKILL_LINE_CATEGORY_FIELDS.NAME_ZH_CN]: '专业',
    }),
  ]),
  SkillLineAbility: encodeWdbc([
    sparseRow(SKILL_LINE_ABILITY_LAYOUT, {
      [SKILL_LINE_ABILITY_FIELDS.ID]: 1,
      [SKILL_LINE_ABILITY_FIELDS.SKILL_LINE]: 197,
      [SKILL_LINE_ABILITY_FIELDS.SPELL]: 5699,
      [SKILL_LINE_ABILITY_FIELDS.MIN_SKILL_LINE_RANK]: 75,
      [SKILL_LINE_ABILITY_FIELDS.ACQUIRE_METHOD]: 1,
      [SKILL_LINE_ABILITY_FIELDS.TRIVIAL_SKILL_LINE_RANK_HIGH]: 125,
      [SKILL_LINE_ABILITY_FIELDS.TRIVIAL_SKILL_LINE_RANK_LOW]: 100,
    }),
  ]),
  GlyphProperties: encodeWdbc([
    [161, 54810, 0, 10],
    [162, 0, 1, 11],
  ]),
  Talent: encodeWdbc([
    sparseRow(TALENT_LAYOUT, {
      [TALENT_FIELDS.ID]: 1,
      [TALENT_FIELDS.TAB_ID]: 7,
      [TALENT_FIELDS.TIER_ID]: 0,
      [TALENT_FIELDS.COLUMN_INDEX]: 1,
      [TALENT_FIELDS.SPELL_RANK_1]: 133,
      [at(TALENT_FIELDS.SPELL_RANK_1, 2)]: 0,
    }),
    sparseRow(TALENT_LAYOUT, {
      [TALENT_FIELDS.ID]: 2,
      [TALENT_FIELDS.TAB_ID]: 7,
      [TALENT_FIELDS.TIER_ID]: 1,
      [TALENT_FIELDS.COLUMN_INDEX]: 1,
      [TALENT_FIELDS.SPELL_RANK_1]: 11113,
      [at(TALENT_FIELDS.PREREQ_TALENT_1, 1)]: 1,
      [at(TALENT_FIELDS.PREREQ_RANK_1, 1)]: 3,
    }),
  ]),
  TalentTab: encodeWdbc([
    sparseRow(TALENT_TAB_LAYOUT, {
      [TALENT_TAB_FIELDS.ID]: 7,
      [TALENT_TAB_FIELDS.NAME_ZH_CN]: '火焰',
      [TALENT_TAB_FIELDS.CLASS_MASK]: 128,
      [TALENT_TAB_FIELDS.SPELL_ICON_ID]: 1,
      [TALENT_TAB_FIELDS.ORDER_INDEX]: 0,
      [TALENT_TAB_FIELDS.BACKGROUND_FILE]: 'MageFire',
    }),
  ]),
};

const opened = (layout: DbcLayout) => openDbcBuffer(layout, FILES[layout.name]!);
const tables = parseSpellDbcTables(
  opened(SPELL_LAYOUT),
  opened(SPELL_ICON_LAYOUT),
  opened(SPELL_CAST_TIMES_LAYOUT),
  opened(SPELL_DURATION_LAYOUT),
  opened(SPELL_RADIUS_LAYOUT),
  opened(SPELL_RANGE_LAYOUT),
  opened(SPELL_MECHANIC_LAYOUT),
  opened(SPELL_DISPEL_TYPE_LAYOUT),
  opened(SPELL_DIFFICULTY_LAYOUT),
  opened(SPELL_DESCRIPTION_VARIABLES_LAYOUT),
  opened(SKILL_LINE_LAYOUT),
  opened(SKILL_LINE_CATEGORY_LAYOUT),
  opened(SKILL_LINE_ABILITY_LAYOUT),
  opened(GLYPH_PROPERTIES_LAYOUT),
  opened(TALENT_LAYOUT),
  opened(TALENT_TAB_LAYOUT),
);

describe('parseSpellDbcTables', () => {
  it('当读取 Spell 行时应按效果槽展开并把 dieSides / basePoints 读为有符号整数', () => {
    const fireball = tables.spells.find((spell) => spell.id === 133)!;
    expect(fireball.nameZh).toBe('火球术');
    expect(fireball.rankZh).toBe('等级 1');
    expect(fireball.category).toBe(113);
    expect(fireball.attributesEx).toBe(0x80);
    expect(fireball.attributesEx3).toBe(0);
    expect(fireball.attributesEx6).toBe(0);
    expect(fireball.attributesEx7).toBe(0);
    expect(fireball.powerType).toBe(0);
    expect(fireball.manaCostPct).toBe(8);
    expect(fireball.startRecoveryCategory).toBe(133);
    expect(fireball.startRecoveryTime).toBe(1500);
    expect(fireball.maxTargets).toBe(1);
    expect(fireball.stackAmount).toBe(3);
    expect(fireball.schoolMask).toBe(4);
    expect(fireball.reagents).toEqual([]);
    expect(fireball.effects).toHaveLength(3);
    expect(fireball.effects[0]).toMatchObject({ effect: 2, dieSides: 9, basePoints: 13 });
    expect(fireball.effects[0]!.bonusCoefficient).toBeCloseTo(0.1, 6);
    expect(fireball.effects[1]).toMatchObject({ effect: 6, aura: 3, triggerSpell: 133 });
    expect(fireball.effects[1]!.amplitude).toBeCloseTo(1.5, 6);
    expect(fireball.effects[1]!.pointsPerCombo).toBeCloseTo(4.5, 6);
    expect(fireball.effects[2]!.effect).toBe(0);
  });

  it('当材料槽位 itemId 或 count 为 0 时应跳过该槽', () => {
    const createCloth = tables.spells.find((spell) => spell.id === 5699)!;
    expect(createCloth.reagents).toEqual([{ itemId: 2320, count: 3 }]);
    expect(createCloth.effects[0]).toMatchObject({ effect: 24, itemType: 4337, miscValue: 197 });
  });

  it('当 SpellIcon 路径带 Interface\\Icons 前缀时应归一为小写裸名', () => {
    expect(tables.icons.get(16)).toBe('spell_fire_flamebolt');
    expect(tables.icons.get(17)).toBe('inv_misc_questionmark');
  });

  it('当关联表仅 zhCN 有值时应读出中文展示名与索引', () => {
    expect(tables.castTimes.get(14)).toEqual({ base: 1500, perLevel: 0, min: 0 });
    expect(tables.durations.get(4)).toEqual({ duration: 4000, perLevel: 0, max: 4000 });
    expect(tables.radii.get(28)).toEqual({ radius: 10, max: 10 });
    expect(tables.ranges.get(7)).toMatchObject({ max1: 35, nameZh: '中远程', shortZh: '35码' });
    expect(tables.mechanics.get(1)).toBe('昏迷');
    expect(tables.dispelTypes.get(1)).toEqual({ nameZh: '魔法', mask: 2, internalName: 'Magic' });
    expect(tables.difficulties.get(1)).toEqual([133, 0, 0, 0]);
  });

  it('当 SpellDescriptionVariables 文本为空时应跳过该行', () => {
    expect(tables.descriptionVariables.get(30)).toBe('$total=${$m1*5}');
    expect(tables.descriptionVariables.has(31)).toBe(false);
  });

  it('当读取专业与雕文表时应保留配方难度阈值并跳过 SpellId 为 0 的雕文', () => {
    expect(tables.skillLines).toEqual([
      {
        id: 197,
        categoryId: 11,
        categoryNameZh: '专业',
        nameZh: '裁缝',
        descriptionZh: '',
        iconId: 136245,
      },
    ]);
    expect(tables.skillLineAbilities).toEqual([
      {
        id: 1,
        skillLine: 197,
        spell: 5699,
        classMask: 0,
        minSkillLineRank: 75,
        acquireMethod: 1,
        trivialHigh: 125,
        trivialLow: 100,
      },
    ]);
    expect(tables.glyphs.get(161)).toEqual({ spellId: 54810, typeFlags: 0, iconId: 10 });
    expect(tables.glyphs.has(162)).toBe(false);
  });

  it('当 Talent 后续等级为 0 时应只保留有效等级，并取首个非零前置天赋', () => {
    expect(tables.talents).toEqual([
      {
        id: 1,
        tabId: 7,
        tier: 0,
        column: 1,
        ranks: [133],
        dependsOnTalentId: null,
        dependsOnRank: null,
      },
      {
        id: 2,
        tabId: 7,
        tier: 1,
        column: 1,
        ranks: [11113],
        dependsOnTalentId: 1,
        dependsOnRank: 3,
      },
    ]);
    expect(tables.talentTabs.get(7)).toEqual({
      nameZh: '火焰',
      classMask: 128,
      iconId: 1,
      orderIndex: 0,
      backgroundFile: 'MageFire',
    });
  });
});

describe('extractSpellDbcTables', () => {
  it('当打开 16 个 DBC 时应产出 49 位指纹并以 Spell 行数作为源库总数', async () => {
    const result = await extractSpellDbcTables(new InMemoryDbcSource(FILES));
    expect(result.totalSourceCount).toBe(2);
    expect(result.tables.spells).toHaveLength(2);
    expect(result.dbcFingerprint).toMatch(/^SP:[0-9a-f]{16},misc:[0-9a-f]{24}$/);
    expect(result.dbcFingerprint).toHaveLength(49);
  });

  it('当 DBC 布局与文件头不一致时应抛出 DbcLayoutError', async () => {
    const broken = new Map(Object.entries(FILES));
    broken.set('Spell', encodeWdbc([[1, 2, 3]]));
    await expect(extractSpellDbcTables(new InMemoryDbcSource(broken))).rejects.toThrow(
      /布局不匹配/,
    );
  });
});
