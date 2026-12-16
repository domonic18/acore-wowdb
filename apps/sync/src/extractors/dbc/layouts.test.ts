import { describe, expect, it } from 'vitest';

import {
  AREA_TABLE_FIELDS,
  AREA_TABLE_LAYOUT,
  CREATURE_DISPLAY_INFO_FIELDS,
  CREATURE_DISPLAY_INFO_LAYOUT,
  CREATURE_FAMILY_FIELDS,
  CREATURE_FAMILY_LAYOUT,
  CREATURE_TYPE_FIELDS,
  CREATURE_TYPE_LAYOUT,
  DUNGEON_MAP_FIELDS,
  DUNGEON_MAP_LAYOUT,
  FACTION_FIELDS,
  FACTION_LAYOUT,
  FACTION_TEMPLATE_FIELDS,
  FACTION_TEMPLATE_LAYOUT,
  ITEM_DISPLAY_INFO_FIELDS,
  ITEM_DISPLAY_INFO_LAYOUT,
  ITEM_EXTENDED_COST_FIELDS,
  ITEM_EXTENDED_COST_LAYOUT,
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
    ['CreatureModelScale', 4],
    ['TextureVariation_3', 8],
    ['PortraitTextureName', 9],
    ['ObjectEffectPackageID', 15],
  ])('当查询字段 %s 时应返回索引 %i', (fieldName, expected) => {
    expect(getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, fieldName)).toBe(expected);
  });

  it('当使用预计算索引常量时应与 getFieldIndex 一致', () => {
    expect(CREATURE_DISPLAY_INFO_FIELDS.ID).toBe(getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'ID'));
    expect(CREATURE_DISPLAY_INFO_FIELDS.PORTRAIT_TEXTURE_NAME).toBe(
      getFieldIndex(CREATURE_DISPLAY_INFO_LAYOUT, 'PortraitTextureName'),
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
        ['ParentFactionID', 'PARENT_FACTION_ID', 18],
        ['Name_lang_5', 'NAME_ZH_CN', 27],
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
