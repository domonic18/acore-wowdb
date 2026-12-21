import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  ACHIEVEMENT_CATEGORY_FIELDS,
  ACHIEVEMENT_CATEGORY_LAYOUT,
  ACHIEVEMENT_CRITERIA_FIELDS,
  ACHIEVEMENT_CRITERIA_LAYOUT,
  ACHIEVEMENT_FIELDS,
  ACHIEVEMENT_LAYOUT,
  AREA_TABLE_FIELDS,
  AREA_TABLE_LAYOUT,
  CHAR_TITLES_FIELDS,
  CHAR_TITLES_LAYOUT,
  CREATURE_DISPLAY_INFO_FIELDS,
  CREATURE_DISPLAY_INFO_LAYOUT,
  CREATURE_FAMILY_FIELDS,
  CREATURE_FAMILY_LAYOUT,
  CREATURE_MODEL_DATA_FIELDS,
  CREATURE_MODEL_DATA_LAYOUT,
  CREATURE_TYPE_FIELDS,
  CREATURE_TYPE_LAYOUT,
  CURRENCY_CATEGORY_FIELDS,
  CURRENCY_CATEGORY_LAYOUT,
  CURRENCY_TYPES_FIELDS,
  CURRENCY_TYPES_LAYOUT,
  DBC_LAYOUTS,
  DUNGEON_MAP_FIELDS,
  DUNGEON_MAP_LAYOUT,
  FACTION_FIELDS,
  FACTION_LAYOUT,
  FACTION_TEMPLATE_FIELDS,
  FACTION_TEMPLATE_LAYOUT,
  GLYPH_PROPERTIES_FIELDS,
  GLYPH_PROPERTIES_LAYOUT,
  GLYPH_SLOT_FIELDS,
  GLYPH_SLOT_LAYOUT,
  HOLIDAY_DESCRIPTIONS_FIELDS,
  HOLIDAY_DESCRIPTIONS_LAYOUT,
  HOLIDAY_NAMES_FIELDS,
  HOLIDAY_NAMES_LAYOUT,
  HOLIDAYS_FIELDS,
  HOLIDAYS_LAYOUT,
  ITEM_DISPLAY_INFO_FIELDS,
  ITEM_DISPLAY_INFO_LAYOUT,
  ITEM_EXTENDED_COST_FIELDS,
  ITEM_EXTENDED_COST_LAYOUT,
  ITEM_FIELDS,
  ITEM_LAYOUT,
  ITEM_SET_FIELDS,
  ITEM_SET_LAYOUT,
  ITEM_SUBCLASS_FIELDS,
  ITEM_SUBCLASS_LAYOUT,
  LOCK_FIELDS,
  LOCK_LAYOUT,
  LOCK_TYPE_FIELDS,
  LOCK_TYPE_LAYOUT,
  MAP_FIELDS,
  MAP_LAYOUT,
  QUEST_FACTION_REWARD_FIELDS,
  QUEST_FACTION_REWARD_LAYOUT,
  QUEST_INFO_FIELDS,
  QUEST_INFO_LAYOUT,
  QUEST_SORT_FIELDS,
  QUEST_SORT_LAYOUT,
  QUEST_XP_FIELDS,
  QUEST_XP_LAYOUT,
  SKILL_LINE_ABILITY_FIELDS,
  SKILL_LINE_ABILITY_LAYOUT,
  SKILL_LINE_CATEGORY_FIELDS,
  SKILL_LINE_CATEGORY_LAYOUT,
  SKILL_LINE_FIELDS,
  SKILL_LINE_LAYOUT,
  SPELL_CAST_TIMES_FIELDS,
  SPELL_CAST_TIMES_LAYOUT,
  SPELL_DESCRIPTION_VARIABLES_FIELDS,
  SPELL_DESCRIPTION_VARIABLES_LAYOUT,
  SPELL_DIFFICULTY_FIELDS,
  SPELL_DIFFICULTY_LAYOUT,
  SPELL_DISPEL_TYPE_FIELDS,
  SPELL_DISPEL_TYPE_LAYOUT,
  SPELL_DURATION_FIELDS,
  SPELL_DURATION_LAYOUT,
  SPELL_FIELDS,
  SPELL_ICON_FIELDS,
  SPELL_ICON_LAYOUT,
  SPELL_LAYOUT,
  SPELL_MECHANIC_FIELDS,
  SPELL_MECHANIC_LAYOUT,
  SPELL_RADIUS_FIELDS,
  SPELL_RADIUS_LAYOUT,
  SPELL_RANGE_FIELDS,
  SPELL_RANGE_LAYOUT,
  SPELL_ITEM_ENCHANTMENT_FIELDS,
  SPELL_ITEM_ENCHANTMENT_LAYOUT,
  TALENT_FIELDS,
  TALENT_LAYOUT,
  TALENT_TAB_FIELDS,
  TALENT_TAB_LAYOUT,
  WORLD_MAP_AREA_FIELDS,
  WORLD_MAP_AREA_LAYOUT,
  type DbcLayout,
  getFieldIndex,
} from './layouts.js';

describe('ITEM_DISPLAY_INFO_LAYOUT', () => {
  it('当按声明核对结构时应与 WoWDBDefs 3.3.5.12340 列序一致', () => {
    expect(ITEM_DISPLAY_INFO_LAYOUT.fieldCount).toBe(25);
    expect(ITEM_DISPLAY_INFO_LAYOUT.recordSize).toBe(100);
    expect(ITEM_DISPLAY_INFO_LAYOUT.fields).toHaveLength(25);
    expect(ITEM_DISPLAY_INFO_LAYOUT.build).toBe('3.3.5.12340');
  });

  it('当检查字段名时应保持唯一且 recordSize 等于 fieldCount × 4', () => {
    const names = ITEM_DISPLAY_INFO_LAYOUT.fields.map((field) => field.name);
    expect(new Set(names).size).toBe(names.length);
    expect(ITEM_DISPLAY_INFO_LAYOUT.recordSize).toBe(ITEM_DISPLAY_INFO_LAYOUT.fieldCount * 4);
  });

  it.each([
    ['ID', 0],
    ['InventoryIcon_1', 5],
    ['InventoryIcon_2', 6],
    ['ItemVisual', 23],
    ['ParticleColorID', 24],
  ])('当查询字段 %s 时应返回索引 %i', (fieldName, expected) => {
    expect(getFieldIndex(ITEM_DISPLAY_INFO_LAYOUT, fieldName)).toBe(expected);
  });

  it('当查询不存在字段时应抛错', () => {
    expect(() => getFieldIndex(ITEM_DISPLAY_INFO_LAYOUT, 'NotExists')).toThrow(/不存在字段/);
  });

  it('当使用预计算索引常量时应与 getFieldIndex 一致', () => {
    expect(ITEM_DISPLAY_INFO_FIELDS.ID).toBe(getFieldIndex(ITEM_DISPLAY_INFO_LAYOUT, 'ID'));
    expect(ITEM_DISPLAY_INFO_FIELDS.MODEL_NAME_1).toBe(
      getFieldIndex(ITEM_DISPLAY_INFO_LAYOUT, 'ModelName_1'),
    );
    expect(ITEM_DISPLAY_INFO_FIELDS.MODEL_NAME_2).toBe(
      getFieldIndex(ITEM_DISPLAY_INFO_LAYOUT, 'ModelName_2'),
    );
    expect(ITEM_DISPLAY_INFO_FIELDS.MODEL_TEXTURE_1).toBe(
      getFieldIndex(ITEM_DISPLAY_INFO_LAYOUT, 'ModelTexture_1'),
    );
    expect(ITEM_DISPLAY_INFO_FIELDS.MODEL_TEXTURE_2).toBe(
      getFieldIndex(ITEM_DISPLAY_INFO_LAYOUT, 'ModelTexture_2'),
    );
    expect(ITEM_DISPLAY_INFO_FIELDS.INVENTORY_ICON_1).toBe(
      getFieldIndex(ITEM_DISPLAY_INFO_LAYOUT, 'InventoryIcon_1'),
    );
    expect(ITEM_DISPLAY_INFO_FIELDS.INVENTORY_ICON_2).toBe(
      getFieldIndex(ITEM_DISPLAY_INFO_LAYOUT, 'InventoryIcon_2'),
    );
  });
});

describe('CREATURE_DISPLAY_INFO_LAYOUT', () => {
  it('当按声明核对结构时应与本服 DBC 文件头一致', () => {
    expect(CREATURE_DISPLAY_INFO_LAYOUT.fieldCount).toBe(16);
    expect(CREATURE_DISPLAY_INFO_LAYOUT.recordSize).toBe(64);
    expect(CREATURE_DISPLAY_INFO_LAYOUT.fields).toHaveLength(16);
  });

  it('当检查字段名时应保持唯一且 recordSize 等于 fieldCount × 4', () => {
    const names = CREATURE_DISPLAY_INFO_LAYOUT.fields.map((field) => field.name);
    expect(new Set(names).size).toBe(names.length);
    expect(CREATURE_DISPLAY_INFO_LAYOUT.recordSize).toBe(
      CREATURE_DISPLAY_INFO_LAYOUT.fieldCount * 4,
    );
  });

  it.each([
    ['ID', 0],
    ['SoundID', 2],
    ['CreatureModelScale', 4],
    ['TextureVariation_3', 8],
    ['PortraitTextureName', 9],
    ['NPCSoundID', 12],
    ['ObjectEffectPackageID', 15],
  ])('当查询字段 %s 时应返回索引 %i', (fieldName, expected) => {
    expect(getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, fieldName)).toBe(expected);
  });

  it('当使用预计算索引常量时应与 getFieldIndex 一致', () => {
    expect(CREATURE_DISPLAY_INFO_FIELDS.ID).toBe(getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'ID'));
    expect(CREATURE_DISPLAY_INFO_FIELDS.MODEL_ID).toBe(
      getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'ModelID'),
    );
    expect(CREATURE_DISPLAY_INFO_FIELDS.SOUND_ID).toBe(
      getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'SoundID'),
    );
    expect(CREATURE_DISPLAY_INFO_FIELDS.EXTENDED_DISPLAY_INFO_ID).toBe(
      getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'ExtendedDisplayInfoID'),
    );
    expect(CREATURE_DISPLAY_INFO_FIELDS.TEXTURE_VARIATION_1).toBe(
      getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'TextureVariation_1'),
    );
    expect(CREATURE_DISPLAY_INFO_FIELDS.TEXTURE_VARIATION_3).toBe(
      getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'TextureVariation_3'),
    );
    expect(CREATURE_DISPLAY_INFO_FIELDS.PORTRAIT_TEXTURE_NAME).toBe(
      getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'PortraitTextureName'),
    );
    expect(CREATURE_DISPLAY_INFO_FIELDS.NPC_SOUND_ID).toBe(
      getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'NPCSoundID'),
    );
  });
});

describe('CREATURE_MODEL_DATA_LAYOUT', () => {
  it('当按声明核对结构时应与本服 DBC 文件头一致', () => {
    expect(CREATURE_MODEL_DATA_LAYOUT.fieldCount).toBe(28);
    expect(CREATURE_MODEL_DATA_LAYOUT.recordSize).toBe(112);
    expect(CREATURE_MODEL_DATA_LAYOUT.fields).toHaveLength(28);
  });

  it('当检查字段名时应保持唯一且 recordSize 等于 fieldCount × 4', () => {
    const names = CREATURE_MODEL_DATA_LAYOUT.fields.map((field) => field.name);
    expect(new Set(names).size).toBe(names.length);
    expect(CREATURE_MODEL_DATA_LAYOUT.recordSize).toBe(CREATURE_MODEL_DATA_LAYOUT.fieldCount * 4);
  });

  it.each([
    ['ID', 0],
    ['ModelPath', 2],
    ['ModelScale', 4],
    ['MissileCollisionRaise', 27],
  ])('当查询字段 %s 时应返回索引 %i', (fieldName, expected) => {
    expect(getFieldIndex(CREATURE_MODEL_DATA_LAYOUT, fieldName)).toBe(expected);
  });

  it('当使用预计算索引常量时应与 getFieldIndex 一致', () => {
    expect(CREATURE_MODEL_DATA_FIELDS.ID).toBe(getFieldIndex(CREATURE_MODEL_DATA_LAYOUT, 'ID'));
    expect(CREATURE_MODEL_DATA_FIELDS.MODEL_PATH).toBe(
      getFieldIndex(CREATURE_MODEL_DATA_LAYOUT, 'ModelPath'),
    );
    expect(CREATURE_MODEL_DATA_FIELDS.MODEL_SCALE).toBe(
      getFieldIndex(CREATURE_MODEL_DATA_LAYOUT, 'ModelScale'),
    );
  });
});

describe('CREATURE_FAMILY_LAYOUT', () => {
  it('当按声明核对结构时应与本服 DBC 文件头一致', () => {
    expect(CREATURE_FAMILY_LAYOUT.fieldCount).toBe(28);
    expect(CREATURE_FAMILY_LAYOUT.recordSize).toBe(112);
    expect(CREATURE_FAMILY_LAYOUT.fields).toHaveLength(28);
  });

  it('当检查字段名时应保持唯一且 recordSize 等于 fieldCount × 4', () => {
    const names = CREATURE_FAMILY_LAYOUT.fields.map((field) => field.name);
    expect(new Set(names).size).toBe(names.length);
    expect(CREATURE_FAMILY_LAYOUT.recordSize).toBe(CREATURE_FAMILY_LAYOUT.fieldCount * 4);
  });

  it.each([
    ['ID', 0],
    ['CategoryEnumID', 9],
    ['Name_lang_1', 10],
    ['Name_lang_5', 14],
    ['Name_lang_mask', 26],
    ['IconFile', 27],
  ])('当查询字段 %s 时应返回索引 %i', (fieldName, expected) => {
    expect(getFieldIndex(CREATURE_FAMILY_LAYOUT, fieldName)).toBe(expected);
  });

  it('当使用预计算索引常量时应与 getFieldIndex 一致', () => {
    expect(CREATURE_FAMILY_FIELDS.ID).toBe(getFieldIndex(CREATURE_FAMILY_LAYOUT, 'ID'));
    expect(CREATURE_FAMILY_FIELDS.NAME_ZH_CN).toBe(
      getFieldIndex(CREATURE_FAMILY_LAYOUT, 'Name_lang_5'),
    );
    expect(CREATURE_FAMILY_FIELDS.ICON_FILE).toBe(
      getFieldIndex(CREATURE_FAMILY_LAYOUT, 'IconFile'),
    );
  });
});

describe('CREATURE_TYPE_LAYOUT', () => {
  it('当按声明核对结构时应与本服 DBC 文件头一致', () => {
    expect(CREATURE_TYPE_LAYOUT.fieldCount).toBe(19);
    expect(CREATURE_TYPE_LAYOUT.recordSize).toBe(76);
    expect(CREATURE_TYPE_LAYOUT.fields).toHaveLength(19);
  });

  it('当检查字段名时应保持唯一且 recordSize 等于 fieldCount × 4', () => {
    const names = CREATURE_TYPE_LAYOUT.fields.map((field) => field.name);
    expect(new Set(names).size).toBe(names.length);
    expect(CREATURE_TYPE_LAYOUT.recordSize).toBe(CREATURE_TYPE_LAYOUT.fieldCount * 4);
  });

  it.each([
    ['ID', 0],
    ['Name_lang_5', 5],
    ['Name_lang_mask', 17],
    ['Flags', 18],
  ])('当查询字段 %s 时应返回索引 %i', (fieldName, expected) => {
    expect(getFieldIndex(CREATURE_TYPE_LAYOUT, fieldName)).toBe(expected);
  });

  it('当使用预计算索引常量时应与 getFieldIndex 一致', () => {
    expect(CREATURE_TYPE_FIELDS.ID).toBe(getFieldIndex(CREATURE_TYPE_LAYOUT, 'ID'));
    expect(CREATURE_TYPE_FIELDS.NAME_ZH_CN).toBe(
      getFieldIndex(CREATURE_TYPE_LAYOUT, 'Name_lang_5'),
    );
  });
});

type LayoutCase = readonly [string, DbcLayout, number, number];
type FieldCase = readonly [
  string,
  DbcLayout,
  Readonly<Record<string, number>>,
  readonly (readonly [string, string, number])[],
];

const WORLD_LAYOUTS: readonly LayoutCase[] = [
  ['AreaTable', AREA_TABLE_LAYOUT, 36, 144],
  ['Map', MAP_LAYOUT, 66, 264],
  ['WorldMapArea', WORLD_MAP_AREA_LAYOUT, 11, 44],
  ['DungeonMap', DUNGEON_MAP_LAYOUT, 8, 32],
  ['FactionTemplate', FACTION_TEMPLATE_LAYOUT, 14, 56],
  ['Faction', FACTION_LAYOUT, 57, 228],
  ['Lock', LOCK_LAYOUT, 33, 132],
  ['LockType', LOCK_TYPE_LAYOUT, 53, 212],
  ['ItemExtendedCost', ITEM_EXTENDED_COST_LAYOUT, 16, 64],
  ['QuestXP', QUEST_XP_LAYOUT, 11, 44],
  ['QuestFactionReward', QUEST_FACTION_REWARD_LAYOUT, 11, 44],
  ['QuestSort', QUEST_SORT_LAYOUT, 18, 72],
  ['QuestInfo', QUEST_INFO_LAYOUT, 18, 72],
];

describe('世界 / 阵营 / 锁 / 扩展代价 DBC 布局', () => {
  it.each(WORLD_LAYOUTS)(
    '当核对 %s 结构时应与 WoWDBDefs 3.3.5.12340 文件头一致且字段名唯一',
    (_name, layout, fieldCount, recordSize) => {
      expect(layout.fieldCount).toBe(fieldCount);
      expect(layout.recordSize).toBe(recordSize);
      expect(layout.fields).toHaveLength(fieldCount);
      const names = layout.fields.map((field) => field.name);
      expect(new Set(names).size).toBe(names.length);
      expect(layout.recordSize).toBe(fieldCount * 4);
    },
  );

  // [布局名, 布局, 预计算索引常量, [[DBC 字段名, 常量键, 索引]]]；locstring 第 5 项 = zhCN
  const FIELD_CASES: readonly FieldCase[] = [
    [
      'AreaTable',
      AREA_TABLE_LAYOUT,
      AREA_TABLE_FIELDS,
      [
        ['ID', 'ID', 0],
        ['ContinentID', 'CONTINENT_ID', 1],
        ['ParentAreaID', 'PARENT_AREA_ID', 2],
        ['AreaLevel', 'AREA_LEVEL', 10],
        ['ExplorationLevel', 'EXPLORATION_LEVEL', 9],
        ['AreaName_lang_5', 'AREA_NAME_ZH_CN', 15],
        ['FactionGroupMask', 'FACTION_GROUP_MASK', 28],
      ],
    ],
    [
      'Map',
      MAP_LAYOUT,
      MAP_FIELDS,
      [
        ['ID', 'ID', 0],
        ['InstanceType', 'INSTANCE_TYPE', 2],
        ['MapName_lang_5', 'MAP_NAME_ZH_CN', 9],
        ['AreaTableID', 'AREA_TABLE_ID', 22],
        ['EntranceMap', 'ENTRANCE_MAP', 59],
        ['Expansion', 'EXPANSION', 63],
        ['MaxPlayers', 'MAX_PLAYERS', 65],
      ],
    ],
    [
      'WorldMapArea',
      WORLD_MAP_AREA_LAYOUT,
      WORLD_MAP_AREA_FIELDS,
      [
        ['MapID', 'MAP_ID', 1],
        ['AreaID', 'AREA_ID', 2],
        ['Loc0', 'LOC0', 4],
        ['Loc3', 'LOC3', 7],
      ],
    ],
    [
      'DungeonMap',
      DUNGEON_MAP_LAYOUT,
      DUNGEON_MAP_FIELDS,
      [
        ['MapID', 'MAP_ID', 1],
        ['Floor', 'FLOOR', 2],
        ['LocY_0', 'LOC_Y_0', 3],
        ['LocX_1', 'LOC_X_1', 6],
      ],
    ],
    [
      'FactionTemplate',
      FACTION_TEMPLATE_LAYOUT,
      FACTION_TEMPLATE_FIELDS,
      [
        ['Faction', 'FACTION', 1],
        ['OurMask', 'OUR_MASK', 3],
        ['FriendlyMask', 'FRIENDLY_MASK', 4],
        ['HostileMask', 'HOSTILE_MASK', 5],
        ['EnemyFaction_1', 'ENEMY_FACTION_1', 6],
        ['FriendFaction_1', 'FRIEND_FACTION_1', 10],
      ],
    ],
    [
      'Faction',
      FACTION_LAYOUT,
      FACTION_FIELDS,
      [
        ['ReputationListID', 'REPUTATION_LIST_ID', 1],
        ['BaseRepRaceMask_1', 'BASE_REP_RACE_MASK_1', 2],
        ['BaseRepValue_1', 'BASE_REP_VALUE_1', 10],
        ['ReputationFlags_1', 'REPUTATION_FLAGS_1', 14],
        ['ParentFactionID', 'PARENT_FACTION_ID', 18],
        ['SpilloverRateIn', 'SPILLOVER_RATE_IN', 19],
        ['SpilloverMaxRankIn', 'SPILLOVER_MAX_RANK_IN', 21],
        ['ParentFactionCap', 'PARENT_FACTION_CAP', 22],
        ['Name_lang_5', 'NAME_ZH_CN', 27],
        ['Description_lang_5', 'DESCRIPTION_ZH_CN', 44],
      ],
    ],
    [
      'Lock',
      LOCK_LAYOUT,
      LOCK_FIELDS,
      [
        ['Type_1', 'TYPE_1', 1],
        ['Index_1', 'INDEX_1', 9],
        ['Skill_1', 'SKILL_1', 17],
      ],
    ],
    ['LockType', LOCK_TYPE_LAYOUT, LOCK_TYPE_FIELDS, [['Name_lang_5', 'NAME_ZH_CN', 5]]],
    [
      'ItemExtendedCost',
      ITEM_EXTENDED_COST_LAYOUT,
      ITEM_EXTENDED_COST_FIELDS,
      [
        ['ReqHonorPoints', 'REQ_HONOR_POINTS', 1],
        ['ReqItem_1', 'REQ_ITEM_1', 4],
        ['ReqItemCount_1', 'REQ_ITEM_COUNT_1', 9],
        ['ReqPersonalArenaRating', 'REQ_PERSONAL_ARENA_RATING', 14],
      ],
    ],
    ['QuestXP', QUEST_XP_LAYOUT, QUEST_XP_FIELDS, [['Difficulty_1', 'DIFFICULTY_1', 1]]],
    [
      'QuestFactionReward',
      QUEST_FACTION_REWARD_LAYOUT,
      QUEST_FACTION_REWARD_FIELDS,
      [['Difficulty_1', 'DIFFICULTY_1', 1]],
    ],
    [
      'QuestSort',
      QUEST_SORT_LAYOUT,
      QUEST_SORT_FIELDS,
      [['SortName_lang_5', 'SORT_NAME_ZH_CN', 5]],
    ],
    [
      'QuestInfo',
      QUEST_INFO_LAYOUT,
      QUEST_INFO_FIELDS,
      [['InfoName_lang_5', 'INFO_NAME_ZH_CN', 5]],
    ],
  ];

  it.each(FIELD_CASES)(
    '当查询 %s 字段索引时预计算常量应与 getFieldIndex 一致',
    (_name, layout, fields, cases) => {
      for (const [fieldName, key, expected] of cases) {
        expect(getFieldIndex(layout, fieldName)).toBe(expected);
        expect(fields[key]).toBe(expected);
      }
    },
  );

  it('当遍历锁的 8 组打开方式时 Action_1 应紧随 8 个 Skill 之后', () => {
    expect(getFieldIndex(LOCK_LAYOUT, 'Action_1')).toBe(25);
    expect(getFieldIndex(LOCK_LAYOUT, 'Skill_8')).toBe(24);
  });
});

const SPELL_LAYOUTS: readonly LayoutCase[] = [
  ['Spell', SPELL_LAYOUT, 234, 936],
  ['SpellIcon', SPELL_ICON_LAYOUT, 2, 8],
  ['SpellCastTimes', SPELL_CAST_TIMES_LAYOUT, 4, 16],
  ['SpellDuration', SPELL_DURATION_LAYOUT, 4, 16],
  ['SpellRadius', SPELL_RADIUS_LAYOUT, 4, 16],
  ['SpellRange', SPELL_RANGE_LAYOUT, 40, 160],
  ['SpellMechanic', SPELL_MECHANIC_LAYOUT, 18, 72],
  ['SpellDispelType', SPELL_DISPEL_TYPE_LAYOUT, 21, 84],
  ['SpellDifficulty', SPELL_DIFFICULTY_LAYOUT, 5, 20],
  ['SpellDescriptionVariables', SPELL_DESCRIPTION_VARIABLES_LAYOUT, 2, 8],
  ['SkillLine', SKILL_LINE_LAYOUT, 56, 224],
  ['SkillLineCategory', SKILL_LINE_CATEGORY_LAYOUT, 19, 76],
  ['SkillLineAbility', SKILL_LINE_ABILITY_LAYOUT, 14, 56],
  ['GlyphProperties', GLYPH_PROPERTIES_LAYOUT, 4, 16],
  ['GlyphSlot', GLYPH_SLOT_LAYOUT, 3, 12],
  ['Talent', TALENT_LAYOUT, 23, 92],
  ['TalentTab', TALENT_TAB_LAYOUT, 24, 96],
];

describe('法术 / 专业 DBC 布局', () => {
  it.each(SPELL_LAYOUTS)(
    '当核对 %s 结构时应与本服 DBC 文件头一致且字段名唯一',
    (_name, layout, fieldCount, recordSize) => {
      expect(layout.fieldCount).toBe(fieldCount);
      expect(layout.recordSize).toBe(recordSize);
      expect(layout.fields).toHaveLength(fieldCount);
      const names = layout.fields.map((field) => field.name);
      expect(new Set(names).size).toBe(names.length);
      expect(layout.recordSize).toBe(fieldCount * 4);
    },
  );

  const FIELD_CASES: readonly FieldCase[] = [
    [
      'Spell',
      SPELL_LAYOUT,
      SPELL_FIELDS,
      [
        ['ID', 'ID', 0],
        ['DispelType', 'DISPEL_TYPE', 2],
        ['CastingTimeIndex', 'CASTING_TIME_INDEX', 28],
        ['DurationIndex', 'DURATION_INDEX', 40],
        ['PowerType', 'POWER_TYPE', 41],
        ['ManaCost', 'MANA_COST', 42],
        ['RangeIndex', 'RANGE_INDEX', 46],
        ['Reagent_1', 'REAGENT_1', 52],
        ['ReagentCount_1', 'REAGENT_COUNT_1', 60],
        ['Effect_1', 'EFFECT_1', 71],
        ['EffectDieSides_1', 'EFFECT_DIE_SIDES_1', 74],
        ['EffectBasePoints_1', 'EFFECT_BASE_POINTS_1', 80],
        ['EffectAura_1', 'EFFECT_AURA_1', 95],
        ['EffectItemType_1', 'EFFECT_ITEM_TYPE_1', 107],
        ['EffectMiscValue_1', 'EFFECT_MISC_VALUE_1', 110],
        ['EffectTriggerSpell_1', 'EFFECT_TRIGGER_SPELL_1', 116],
        ['EffectPointsPerCombo_1', 'EFFECT_POINTS_PER_COMBO_1', 119],
        ['SpellVisualID_1', 'SPELL_VISUAL_ID_1', 131],
        ['SpellVisualID_2', 'SPELL_VISUAL_ID_2', 132],
        ['EffectBonusCoefficient_1', 'EFFECT_BONUS_COEFFICIENT_1', 229],
        ['EffectAmplitude_1', 'EFFECT_AMPLITUDE_1', 101],
        ['ProcChance', 'PROC_CHANCE', 35],
        ['ProcCharges', 'PROC_CHARGES', 36],
        ['SpellLevel', 'SPELL_LEVEL', 39],
        ['SpellIconID', 'SPELL_ICON_ID', 133],
        ['Name_lang_5', 'NAME_ZH_CN', 140],
        ['NameSubtext_lang_5', 'NAME_SUBTEXT_ZH_CN', 157],
        ['Description_lang_5', 'DESCRIPTION_ZH_CN', 174],
        ['AuraDescription_lang_5', 'AURA_DESCRIPTION_ZH_CN', 191],
        ['ManaCostPct', 'MANA_COST_PCT', 204],
        ['StartRecoveryCategory', 'START_RECOVERY_CATEGORY', 205],
        ['StartRecoveryTime', 'START_RECOVERY_TIME', 206],
        ['MaxTargetLevel', 'MAX_TARGET_LEVEL', 207],
        ['MaxTargets', 'MAX_TARGETS', 212],
        ['SchoolMask', 'SCHOOL_MASK', 225],
        ['DescriptionVariablesID', 'DESCRIPTION_VARIABLES_ID', 232],
        ['Difficulty', 'DIFFICULTY', 233],
      ],
    ],
    [
      'SpellIcon',
      SPELL_ICON_LAYOUT,
      SPELL_ICON_FIELDS,
      [['TextureFilename', 'TEXTURE_FILENAME', 1]],
    ],
    [
      'SpellCastTimes',
      SPELL_CAST_TIMES_LAYOUT,
      SPELL_CAST_TIMES_FIELDS,
      [
        ['Base', 'BASE', 1],
        ['PerLevel', 'PER_LEVEL', 2],
        ['Min', 'MIN', 3],
      ],
    ],
    [
      'SpellDuration',
      SPELL_DURATION_LAYOUT,
      SPELL_DURATION_FIELDS,
      [
        ['Duration', 'DURATION', 1],
        ['DurationPerLevel', 'DURATION_PER_LEVEL', 2],
        ['MaxDuration', 'MAX_DURATION', 3],
      ],
    ],
    [
      'SpellRadius',
      SPELL_RADIUS_LAYOUT,
      SPELL_RADIUS_FIELDS,
      [
        ['Radius', 'RADIUS', 1],
        ['RadiusMax', 'RADIUS_MAX', 3],
      ],
    ],
    [
      'SpellRange',
      SPELL_RANGE_LAYOUT,
      SPELL_RANGE_FIELDS,
      [
        ['RangeMin_1', 'RANGE_MIN_1', 1],
        ['RangeMin_2', 'RANGE_MIN_2', 2],
        ['RangeMax_1', 'RANGE_MAX_1', 3],
        ['RangeMax_2', 'RANGE_MAX_2', 4],
        ['Flags', 'FLAGS', 5],
        ['DisplayName_lang_5', 'DISPLAY_NAME_ZH_CN', 10],
        ['DisplayNameShort_lang_5', 'DISPLAY_NAME_SHORT_ZH_CN', 27],
      ],
    ],
    [
      'SpellMechanic',
      SPELL_MECHANIC_LAYOUT,
      SPELL_MECHANIC_FIELDS,
      [['Name_lang_5', 'NAME_ZH_CN', 5]],
    ],
    [
      'SpellDispelType',
      SPELL_DISPEL_TYPE_LAYOUT,
      SPELL_DISPEL_TYPE_FIELDS,
      [
        ['Name_lang_5', 'NAME_ZH_CN', 5],
        ['Mask', 'MASK', 18],
        ['ImmunityPossible', 'IMMUNITY_POSSIBLE', 19],
        ['InternalName', 'INTERNAL_NAME', 20],
      ],
    ],
    [
      'SpellDifficulty',
      SPELL_DIFFICULTY_LAYOUT,
      SPELL_DIFFICULTY_FIELDS,
      [['DifficultySpellID_1', 'DIFFICULTY_SPELL_ID_1', 1]],
    ],
    [
      'SpellDescriptionVariables',
      SPELL_DESCRIPTION_VARIABLES_LAYOUT,
      SPELL_DESCRIPTION_VARIABLES_FIELDS,
      [['Variables', 'VARIABLES', 1]],
    ],
    [
      'SkillLine',
      SKILL_LINE_LAYOUT,
      SKILL_LINE_FIELDS,
      [
        ['CategoryID', 'CATEGORY_ID', 1],
        ['DisplayName_lang_5', 'DISPLAY_NAME_ZH_CN', 7],
        ['Description_lang_5', 'DESCRIPTION_ZH_CN', 24],
        ['SpellIconID', 'SPELL_ICON_ID', 37],
        ['AlternateVerb_lang_5', 'ALTERNATE_VERB_ZH_CN', 42],
        ['CanLink', 'CAN_LINK', 55],
      ],
    ],
    [
      'SkillLineCategory',
      SKILL_LINE_CATEGORY_LAYOUT,
      SKILL_LINE_CATEGORY_FIELDS,
      [
        ['Name_lang_5', 'NAME_ZH_CN', 5],
        ['SortIndex', 'SORT_INDEX', 18],
      ],
    ],
    [
      'SkillLineAbility',
      SKILL_LINE_ABILITY_LAYOUT,
      SKILL_LINE_ABILITY_FIELDS,
      [
        ['SkillLine', 'SKILL_LINE', 1],
        ['Spell', 'SPELL', 2],
        ['MinSkillLineRank', 'MIN_SKILL_LINE_RANK', 7],
        ['AcquireMethod', 'ACQUIRE_METHOD', 9],
        ['TrivialSkillLineRankHigh', 'TRIVIAL_SKILL_LINE_RANK_HIGH', 10],
        ['TrivialSkillLineRankLow', 'TRIVIAL_SKILL_LINE_RANK_LOW', 11],
        ['CharacterPoints_1', 'CHARACTER_POINTS_1', 12],
      ],
    ],
    [
      'GlyphProperties',
      GLYPH_PROPERTIES_LAYOUT,
      GLYPH_PROPERTIES_FIELDS,
      [
        ['SpellID', 'SPELL_ID', 1],
        ['GlyphSlotFlags', 'GLYPH_SLOT_FLAGS', 2],
        ['SpellIconID', 'SPELL_ICON_ID', 3],
      ],
    ],
    ['GlyphSlot', GLYPH_SLOT_LAYOUT, GLYPH_SLOT_FIELDS, [['Type', 'TYPE', 1]]],
    [
      'Talent',
      TALENT_LAYOUT,
      TALENT_FIELDS,
      [
        ['TabID', 'TAB_ID', 1],
        ['TierID', 'TIER_ID', 2],
        ['ColumnIndex', 'COLUMN_INDEX', 3],
        ['SpellRank_1', 'SPELL_RANK_1', 4],
        ['Flags', 'FLAGS', 19],
      ],
    ],
    [
      'TalentTab',
      TALENT_TAB_LAYOUT,
      TALENT_TAB_FIELDS,
      [
        ['Name_lang_5', 'NAME_ZH_CN', 5],
        ['SpellIconID', 'SPELL_ICON_ID', 18],
        ['ClassMask', 'CLASS_MASK', 20],
      ],
    ],
  ];

  it.each(FIELD_CASES)(
    '当查询 %s 字段索引时预计算常量应与 getFieldIndex 一致',
    (_name, layout, fields, cases) => {
      for (const [fieldName, key, expected] of cases) {
        expect(getFieldIndex(layout, fieldName)).toBe(expected);
        expect(fields[key]).toBe(expected);
      }
    },
  );

  it('当检查 Spell 三组效果列时应各自连续排列', () => {
    expect(getFieldIndex(SPELL_LAYOUT, 'Effect_3')).toBe(SPELL_FIELDS.EFFECT_1 + 2);
    expect(getFieldIndex(SPELL_LAYOUT, 'EffectBasePoints_3')).toBe(
      SPELL_FIELDS.EFFECT_BASE_POINTS_1 + 2,
    );
    expect(getFieldIndex(SPELL_LAYOUT, 'EffectMiscValue_3')).toBe(
      SPELL_FIELDS.EFFECT_MISC_VALUE_1 + 2,
    );
    expect(getFieldIndex(SPELL_LAYOUT, 'ReagentCount_8')).toBe(SPELL_FIELDS.REAGENT_COUNT_1 + 7);
  });

  it('当检查 Talent 等级列时应 9 个连续且紧随前置列', () => {
    expect(getFieldIndex(TALENT_LAYOUT, 'SpellRank_9')).toBe(TALENT_FIELDS.SPELL_RANK_1 + 8);
    expect(getFieldIndex(TALENT_LAYOUT, 'PrereqTalent_1')).toBe(TALENT_FIELDS.SPELL_RANK_1 + 9);
  });
});

const DICT_LAYOUTS: readonly LayoutCase[] = [
  ['ItemSet', ITEM_SET_LAYOUT, 53, 212],
  ['Achievement', ACHIEVEMENT_LAYOUT, 62, 248],
  ['Achievement_Category', ACHIEVEMENT_CATEGORY_LAYOUT, 20, 80],
  ['Achievement_Criteria', ACHIEVEMENT_CRITERIA_LAYOUT, 31, 124],
  ['CharTitles', CHAR_TITLES_LAYOUT, 37, 148],
  ['CurrencyCategory', CURRENCY_CATEGORY_LAYOUT, 19, 76],
  ['CurrencyTypes', CURRENCY_TYPES_LAYOUT, 4, 16],
  ['Holidays', HOLIDAYS_LAYOUT, 55, 220],
  ['HolidayNames', HOLIDAY_NAMES_LAYOUT, 18, 72],
  ['HolidayDescriptions', HOLIDAY_DESCRIPTIONS_LAYOUT, 18, 72],
];

describe('字典 DBC 布局（套装 / 成就 / 头衔 / 货币 / 节日）', () => {
  it.each(DICT_LAYOUTS)(
    '当核对 %s 结构时应与本服 DBC 文件头一致且字段名唯一',
    (_name, layout, fieldCount, recordSize) => {
      expect(layout.fieldCount).toBe(fieldCount);
      expect(layout.recordSize).toBe(recordSize);
      expect(layout.fields).toHaveLength(fieldCount);
      const names = layout.fields.map((field) => field.name);
      expect(new Set(names).size).toBe(names.length);
      expect(layout.recordSize).toBe(fieldCount * 4);
    },
  );

  // locstring 第 5 项 = zhCN
  const FIELD_CASES: readonly FieldCase[] = [
    [
      'ItemSet',
      ITEM_SET_LAYOUT,
      ITEM_SET_FIELDS,
      [
        ['Name_lang_5', 'NAME_ZH_CN', 5],
        ['ItemID_1', 'ITEM_ID_1', 18],
        ['Bonus_1', 'BONUS_1', 35],
        ['BonusThreshold_1', 'BONUS_THRESHOLD_1', 43],
        ['RequiredSkillID', 'REQUIRED_SKILL_ID', 51],
        ['RequiredSkillLevel', 'REQUIRED_SKILL_LEVEL', 52],
      ],
    ],
    [
      'Achievement',
      ACHIEVEMENT_LAYOUT,
      ACHIEVEMENT_FIELDS,
      [
        ['Faction', 'FACTION', 1],
        ['Superceded', 'SUPERCEDED', 3],
        ['Description_lang_5', 'DESCRIPTION_ZH_CN', 8],
        ['Title_lang_5', 'TITLE_ZH_CN', 25],
        ['Category', 'CATEGORY', 38],
        ['Points', 'POINTS', 39],
        ['UIOrder', 'UI_ORDER', 40],
        ['Flags', 'FLAGS', 41],
        ['IconID', 'ICON_ID', 42],
        ['Reward_lang_5', 'REWARD_ZH_CN', 47],
        ['MinimumCriteria', 'MINIMUM_CRITERIA', 60],
        ['SharesCriteria', 'SHARES_CRITERIA', 61],
      ],
    ],
    [
      'Achievement_Category',
      ACHIEVEMENT_CATEGORY_LAYOUT,
      ACHIEVEMENT_CATEGORY_FIELDS,
      [
        ['ParentID', 'PARENT_ID', 1],
        ['Name_lang_5', 'NAME_ZH_CN', 6],
        ['SortIndex', 'SORT_INDEX', 19],
      ],
    ],
    [
      'Achievement_Criteria',
      ACHIEVEMENT_CRITERIA_LAYOUT,
      ACHIEVEMENT_CRITERIA_FIELDS,
      [
        ['referredAchievement', 'REFERRED_ACHIEVEMENT', 1],
        ['Type', 'TYPE', 2],
        ['Asset', 'ASSET', 3],
        ['Quantity', 'QUANTITY', 4],
        ['Description_lang_5', 'DESCRIPTION_ZH_CN', 13],
        ['flags', 'FLAGS', 26],
        ['uiOrder', 'UI_ORDER', 30],
      ],
    ],
    [
      'CharTitles',
      CHAR_TITLES_LAYOUT,
      CHAR_TITLES_FIELDS,
      [
        ['conditionId', 'CONDITION_ID', 1],
        ['MaleName_lang_5', 'MALE_NAME_ZH_CN', 6],
        ['FemaleName_lang_5', 'FEMALE_NAME_ZH_CN', 23],
        ['maskId', 'MASK_ID', 36],
      ],
    ],
    [
      'CurrencyCategory',
      CURRENCY_CATEGORY_LAYOUT,
      CURRENCY_CATEGORY_FIELDS,
      [['Name_lang_5', 'NAME_ZH_CN', 6]],
    ],
    [
      'CurrencyTypes',
      CURRENCY_TYPES_LAYOUT,
      CURRENCY_TYPES_FIELDS,
      [
        ['ItemID', 'ITEM_ID', 1],
        ['CategoryID', 'CATEGORY_ID', 2],
      ],
    ],
    [
      'Holidays',
      HOLIDAYS_LAYOUT,
      HOLIDAYS_FIELDS,
      [
        ['TextureFilename_1', 'TEXTURE_FILENAME_1', 37],
        ['HolidayNameID', 'HOLIDAY_NAME_ID', 49],
        ['HolidayDescriptionID', 'HOLIDAY_DESCRIPTION_ID', 50],
        ['TextureFilename', 'TEXTURE_FILENAME', 51],
      ],
    ],
    [
      'HolidayNames',
      HOLIDAY_NAMES_LAYOUT,
      HOLIDAY_NAMES_FIELDS,
      [['Name_lang_5', 'NAME_ZH_CN', 5]],
    ],
    [
      'HolidayDescriptions',
      HOLIDAY_DESCRIPTIONS_LAYOUT,
      HOLIDAY_DESCRIPTIONS_FIELDS,
      [['Description_lang_5', 'DESCRIPTION_ZH_CN', 5]],
    ],
  ];

  it.each(FIELD_CASES)(
    '当查询 %s 字段索引时预计算常量应与 getFieldIndex 一致',
    (_name, layout, fields, cases) => {
      for (const [fieldName, key, expected] of cases) {
        expect(getFieldIndex(layout, fieldName)).toBe(expected);
        expect(fields[key]).toBe(expected);
      }
    },
  );

  it('当检查 ItemSet 部件与加成列时应各自连续排列', () => {
    expect(getFieldIndex(ITEM_SET_LAYOUT, 'ItemID_17')).toBe(ITEM_SET_FIELDS.ITEM_ID_1 + 16);
    expect(getFieldIndex(ITEM_SET_LAYOUT, 'BonusThreshold_8')).toBe(
      ITEM_SET_FIELDS.BONUS_THRESHOLD_1 + 7,
    );
  });

  it('当检查 Holidays 贴图列时应为字符串且名称 / 描述 ID 相邻', () => {
    expect(HOLIDAYS_LAYOUT.fields[HOLIDAYS_FIELDS.TEXTURE_FILENAME]?.type).toBe('string');
    expect(HOLIDAYS_FIELDS.HOLIDAY_DESCRIPTION_ID).toBe(HOLIDAYS_FIELDS.HOLIDAY_NAME_ID + 1);
  });

  it('当检查 SpellItemEnchantment 时应 38 字段 152 字节且名称列 / 宝石列类型正确', () => {
    expect(SPELL_ITEM_ENCHANTMENT_LAYOUT.fieldCount).toBe(38);
    expect(SPELL_ITEM_ENCHANTMENT_LAYOUT.recordSize).toBe(152);
    expect(SPELL_ITEM_ENCHANTMENT_FIELDS.NAME_ZH_CN).toBe(18);
    expect(SPELL_ITEM_ENCHANTMENT_FIELDS.SRC_ITEM_ID).toBe(33);
    expect(SPELL_ITEM_ENCHANTMENT_FIELDS.NAME_ZH_CN).toBe(
      getFieldIndex(SPELL_ITEM_ENCHANTMENT_LAYOUT, 'Name_lang_5'),
    );
    expect(SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_POINTS_MIN_1).toBe(
      SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_1 + SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_SLOTS,
    );
    expect(SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_ARG_1).toBe(
      SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_POINTS_MIN_1 +
        2 * SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_SLOTS,
    );
    expect(SPELL_ITEM_ENCHANTMENT_LAYOUT.fields[SPELL_ITEM_ENCHANTMENT_FIELDS.CHARGES]?.type).toBe(
      'int32',
    );
    expect(
      SPELL_ITEM_ENCHANTMENT_LAYOUT.fields[SPELL_ITEM_ENCHANTMENT_FIELDS.EFFECT_POINTS_MIN_1]?.type,
    ).toBe('int32');
    expect(
      SPELL_ITEM_ENCHANTMENT_LAYOUT.fields[SPELL_ITEM_ENCHANTMENT_FIELDS.SRC_ITEM_ID]?.type,
    ).toBe('uint32');
  });
});

const SOUND_LAYOUTS: readonly LayoutCase[] = [
  ['Item', ITEM_LAYOUT, 8, 32],
  ['ItemSubClass', ITEM_SUBCLASS_LAYOUT, 44, 176],
];

describe('物品 DBC 布局', () => {
  it.each(SOUND_LAYOUTS)(
    '当核对 %s 结构时应与 WoWDBDefs 3.3.5.12340 文件头一致且字段名唯一',
    (_name, layout, fieldCount, recordSize) => {
      expect(layout.fieldCount).toBe(fieldCount);
      expect(layout.recordSize).toBe(recordSize);
      expect(layout.fields).toHaveLength(fieldCount);
      const names = layout.fields.map((field) => field.name);
      expect(new Set(names).size).toBe(names.length);
      expect(layout.recordSize).toBe(fieldCount * 4);
    },
  );

  const FIELD_CASES: readonly FieldCase[] = [
    [
      'Item',
      ITEM_LAYOUT,
      ITEM_FIELDS,
      [
        ['ClassID', 'CLASS_ID', 1],
        ['SubclassID', 'SUBCLASS_ID', 2],
        ['Sound_override_subclassID', 'SOUND_OVERRIDE_SUBCLASS_ID', 3],
        ['Material', 'MATERIAL', 4],
        ['DisplayInfoID', 'DISPLAY_INFO_ID', 5],
        ['InventoryType', 'INVENTORY_TYPE', 6],
        ['SheatheType', 'SHEATHE_TYPE', 7],
      ],
    ],
    [
      'ItemSubClass',
      ITEM_SUBCLASS_LAYOUT,
      ITEM_SUBCLASS_FIELDS,
      [
        ['ClassID', 'CLASS_ID', 0],
        ['SubClassID', 'SUB_CLASS_ID', 1],
        ['WeaponSwingSize', 'WEAPON_SWING_SIZE', 9],
      ],
    ],
  ];

  it.each(FIELD_CASES)(
    '当查询 %s 字段索引时预计算常量应与 getFieldIndex 一致',
    (_name, layout, fields, cases) => {
      for (const [fieldName, key, expected] of cases) {
        expect(getFieldIndex(layout, fieldName)).toBe(expected);
        expect(fields[key]).toBe(expected);
      }
    },
  );

  it('当检查物品布局类型时应与数据语义一致', () => {
    expect(ITEM_LAYOUT.fields[ITEM_FIELDS.SOUND_OVERRIDE_SUBCLASS_ID]?.type).toBe('int32');
    expect(ITEM_SUBCLASS_LAYOUT.fields[ITEM_SUBCLASS_FIELDS.WEAPON_SWING_SIZE]?.type).toBe(
      'uint32',
    );
  });

  it('当检查 ItemSubClass 本地化列时应 17 个一组且 VerboseName 紧随 DisplayName', () => {
    expect(getFieldIndex(ITEM_SUBCLASS_LAYOUT, 'DisplayName_lang_1')).toBe(10);
    expect(getFieldIndex(ITEM_SUBCLASS_LAYOUT, 'DisplayName_lang_mask')).toBe(26);
    expect(getFieldIndex(ITEM_SUBCLASS_LAYOUT, 'VerboseName_lang_1')).toBe(27);
    expect(getFieldIndex(ITEM_SUBCLASS_LAYOUT, 'VerboseName_lang_mask')).toBe(43);
  });
});

describe('DBC_LAYOUTS 注册表', () => {
  it('当扫描源文件的全部 *_LAYOUT 导出时应逐个登记且布局名唯一', () => {
    const source = readFileSync(fileURLToPath(new URL('./layouts.ts', import.meta.url)), 'utf8');
    const exported = [...source.matchAll(/^export const ([A-Z0-9_]+_LAYOUT): DbcLayout = \{/gm)];
    expect(exported.length).toBeGreaterThan(0);
    expect(exported.map((match) => match[1])).toHaveLength(DBC_LAYOUTS.length);
    const names = DBC_LAYOUTS.map((layout) => layout.name);
    expect(new Set(names).size).toBe(names.length);
    for (const layout of DBC_LAYOUTS) {
      expect(layout.recordSize).toBe(layout.fieldCount * 4);
      expect(layout.fields).toHaveLength(layout.fieldCount);
    }
  });

  it('当登记布局时声明版本应固定为 3.3.5.12340', () => {
    for (const layout of DBC_LAYOUTS) expect(layout.build).toBe('3.3.5.12340');
  });
});
