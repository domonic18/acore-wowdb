export type DbcFieldType = 'uint32' | 'int32' | 'float' | 'string';

export interface DbcField {
  readonly name: string;
  readonly type: DbcFieldType;
}

export interface DbcLayout {
  readonly name: string;
  readonly build: '3.3.5.12340';
  /** 列序出处（WoWDBDefs .dbd），用于审计与版本核对 */
  readonly source: string;
  readonly license: string;
  readonly fieldCount: number;
  readonly recordSize: number;
  readonly fields: readonly DbcField[];
}

export function getFieldIndex(layout: DbcLayout, fieldName: string): number {
  const index = layout.fields.findIndex((field) => field.name === fieldName);
  if (index === -1) {
    throw new Error(`DBC 布局 ${layout.name} 中不存在字段 ${fieldName}`);
  }
  return index;
}

/**
 * ItemDisplayInfo.dbc（3.3.5.12340）列序。
 * 来源：WoWDBDefs definitions/ItemDisplayInfo.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const ITEM_DISPLAY_INFO_LAYOUT: DbcLayout = {
  name: 'ItemDisplayInfo',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/ItemDisplayInfo.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 25,
  recordSize: 100,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'ModelName_1', type: 'string' },
    { name: 'ModelName_2', type: 'string' },
    { name: 'ModelTexture_1', type: 'string' },
    { name: 'ModelTexture_2', type: 'string' },
    { name: 'InventoryIcon_1', type: 'string' },
    { name: 'InventoryIcon_2', type: 'string' },
    { name: 'GeosetGroup_1', type: 'int32' },
    { name: 'GeosetGroup_2', type: 'int32' },
    { name: 'GeosetGroup_3', type: 'int32' },
    { name: 'Flags', type: 'int32' },
    { name: 'SpellVisualID', type: 'int32' },
    { name: 'GroupSoundIndex', type: 'int32' },
    { name: 'HelmetGeosetVisID_1', type: 'int32' },
    { name: 'HelmetGeosetVisID_2', type: 'int32' },
    { name: 'Texture_1', type: 'string' },
    { name: 'Texture_2', type: 'string' },
    { name: 'Texture_3', type: 'string' },
    { name: 'Texture_4', type: 'string' },
    { name: 'Texture_5', type: 'string' },
    { name: 'Texture_6', type: 'string' },
    { name: 'Texture_7', type: 'string' },
    { name: 'Texture_8', type: 'string' },
    { name: 'ItemVisual', type: 'int32' },
    { name: 'ParticleColorID', type: 'int32' },
  ],
};

export const ITEM_DISPLAY_INFO_FIELDS = {
  ID: 0,
  INVENTORY_ICON_1: 5,
  INVENTORY_ICON_2: 6,
} as const;

/**
 * 本服 DBC 为 locale 展开版：每个 locstring 落成 16 个 locale 字段 + 1 个 mask 字段，
 * 且仅 zhCN（locale index 4）有值，enUS 等其余语言为空串。
 * 因此 locstring 字段按 `Name_lang_1..16` 逐个声明（位置即索引），不要用 dbd 里的单行 `Name_lang`。
 */
function locstringFields(prefix: string): DbcField[] {
  return [
    ...Array.from({ length: 16 }, (_, i) => ({
      name: `${prefix}_${i + 1}`,
      type: 'string' as const,
    })),
    { name: `${prefix}_mask`, type: 'uint32' as const },
  ];
}

/**
 * CreatureDisplayInfo.dbc（3.3.5.12340）列序。
 * 来源：WoWDBDefs definitions/CreatureDisplayInfo.dbd（BUILD 3.0.1.8820-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const CREATURE_DISPLAY_INFO_LAYOUT: DbcLayout = {
  name: 'CreatureDisplayInfo',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/CreatureDisplayInfo.dbd (BUILD 3.0.1.8820-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 16,
  recordSize: 64,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'ModelID', type: 'uint32' },
    { name: 'SoundID', type: 'uint32' },
    { name: 'ExtendedDisplayInfoID', type: 'uint32' },
    { name: 'CreatureModelScale', type: 'float' },
    { name: 'CreatureModelAlpha', type: 'uint32' },
    { name: 'TextureVariation_1', type: 'string' },
    { name: 'TextureVariation_2', type: 'string' },
    { name: 'TextureVariation_3', type: 'string' },
    { name: 'PortraitTextureName', type: 'string' },
    { name: 'SizeClass', type: 'int32' },
    { name: 'BloodID', type: 'uint32' },
    { name: 'NPCSoundID', type: 'uint32' },
    { name: 'ParticleColorID', type: 'uint32' },
    { name: 'CreatureGeosetData', type: 'int32' },
    { name: 'ObjectEffectPackageID', type: 'uint32' },
  ],
};

export const CREATURE_DISPLAY_INFO_FIELDS = {
  ID: 0,
  /** 头像图标名（裸名，如 `Spell_Nature_Web`），本服仅 138 行非空 */
  PORTRAIT_TEXTURE_NAME: 9,
} as const;

/**
 * CreatureFamily.dbc（3.3.5.12340）列序。
 * 来源：WoWDBDefs definitions/CreatureFamily.dbd（BUILD 3.0.1.8622-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const CREATURE_FAMILY_LAYOUT: DbcLayout = {
  name: 'CreatureFamily',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/CreatureFamily.dbd (BUILD 3.0.1.8622-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 28,
  recordSize: 112,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'MinScale', type: 'float' },
    { name: 'MinScaleLevel', type: 'uint32' },
    { name: 'MaxScale', type: 'float' },
    { name: 'MaxScaleLevel', type: 'uint32' },
    { name: 'SkillLine_1', type: 'uint32' },
    { name: 'SkillLine_2', type: 'uint32' },
    { name: 'PetFoodMask', type: 'uint32' },
    { name: 'PetTalentType', type: 'uint32' },
    { name: 'CategoryEnumID', type: 'uint32' },
    ...locstringFields('Name_lang'),
    { name: 'IconFile', type: 'string' },
  ],
};

export const CREATURE_FAMILY_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 14,
  /** 形如 `Interface\Icons\Ability_Hunter_Pet_Wolf`，入库前需剥离前缀并转小写 */
  ICON_FILE: 27,
} as const;

/**
 * CreatureType.dbc（3.3.5.12340）列序；ID 取值 1..13，`creature_template.type=0` 无对应行。
 * 来源：WoWDBDefs definitions/CreatureType.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const CREATURE_TYPE_LAYOUT: DbcLayout = {
  name: 'CreatureType',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/CreatureType.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 19,
  recordSize: 76,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...locstringFields('Name_lang'),
    { name: 'Flags', type: 'uint32' },
  ],
};

export const CREATURE_TYPE_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 5,
} as const;

/**
 * AreaTable.dbc（3.3.5.12340）列序。
 * 来源：WoWDBDefs definitions/AreaTable.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const AREA_TABLE_LAYOUT: DbcLayout = {
  name: 'AreaTable',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/AreaTable.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 36,
  recordSize: 144,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'ContinentID', type: 'uint32' },
    { name: 'ParentAreaID', type: 'uint32' },
    { name: 'AreaBit', type: 'uint32' },
    { name: 'Flags', type: 'uint32' },
    { name: 'SoundProviderPref', type: 'uint32' },
    { name: 'AmbienceID', type: 'uint32' },
    { name: 'ZoneMusic', type: 'uint32' },
    { name: 'IntroSound', type: 'uint32' },
    { name: 'ExplorationLevel', type: 'uint32' },
    /** 建议等级；副本 / 城市等为 -1 */
    { name: 'AreaLevel', type: 'int32' },
    ...locstringFields('AreaName_lang'),
    /** 阵营控制提示：0 争夺 / 2 联盟 / 6 双方 */
    { name: 'FactionGroupMask', type: 'uint32' },
    { name: 'LiquidTypeOverride_1', type: 'uint32' },
    { name: 'LiquidTypeOverride_2', type: 'uint32' },
    { name: 'LiquidTypeOverride_3', type: 'uint32' },
    { name: 'LiquidTypeOverride_4', type: 'uint32' },
    { name: 'MinElevation', type: 'float' },
    { name: 'ExplorationGlobal', type: 'float' },
    { name: 'PVPCombatMask', type: 'uint32' },
  ],
};

export const AREA_TABLE_FIELDS = {
  ID: 0,
  CONTINENT_ID: 1,
  PARENT_AREA_ID: 2,
  AREA_BIT: 3,
  FLAGS: 4,
  AMBIENCE_ID: 6,
  ZONE_MUSIC: 7,
  INTRO_SOUND: 8,
  EXPLORATION_LEVEL: 9,
  AREA_LEVEL: 10,
  /** locale index 4 = zhCN */
  AREA_NAME_ZH_CN: 15,
  FACTION_GROUP_MASK: 28,
  MIN_ELEVATION: 33,
} as const;

/**
 * Map.dbc（3.3.5.12340）列序。
 * 来源：WoWDBDefs definitions/Map.dbd（BUILD 0.9.1-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const MAP_LAYOUT: DbcLayout = {
  name: 'Map',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Map.dbd (BUILD 0.9.1-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 66,
  recordSize: 264,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Directory', type: 'string' },
    /** 0 大陆 / 1 副本 / 2 团队副本 / 3 战场 / 4 竞技场 */
    { name: 'InstanceType', type: 'uint32' },
    { name: 'Flags', type: 'uint32' },
    { name: 'IsBG', type: 'uint32' },
    ...locstringFields('MapName_lang'),
    /** 实例地图对应的 AreaTable ID（多数副本为 0，需按 ContinentID 反查） */
    { name: 'AreaTableID', type: 'uint32' },
    ...locstringFields('HordeIntro_lang'),
    ...locstringFields('AllianceIntro_lang'),
    { name: 'MultimapID', type: 'uint32' },
    { name: 'BattlefieldMapIconScale', type: 'float' },
    { name: 'EntranceMap', type: 'int32' },
    { name: 'EntranceX', type: 'float' },
    { name: 'EntranceY', type: 'float' },
    { name: 'TimeOfDayOverride', type: 'int32' },
    /** 0 经典旧世 / 1 燃烧的远征 / 2 巫妖王之怒 */
    { name: 'Expansion', type: 'uint32' },
    { name: 'RaidOffset', type: 'uint32' },
    { name: 'MaxPlayers', type: 'uint32' },
  ],
};

export const MAP_FIELDS = {
  ID: 0,
  DIRECTORY: 1,
  INSTANCE_TYPE: 2,
  FLAGS: 3,
  /** locale index 4 = zhCN */
  MAP_NAME_ZH_CN: 9,
  AREA_TABLE_ID: 22,
  ENTRANCE_MAP: 59,
  ENTRANCE_X: 60,
  ENTRANCE_Y: 61,
  EXPANSION: 63,
  MAX_PLAYERS: 65,
} as const;

/**
 * WorldMapArea.dbc（3.3.5.12340）列序；客户端服务端式单语言文件，AreaName 为 enUS。
 * Loc0/Loc1 为游戏 Y 轴上下界、Loc2/Loc3 为 X 轴左右界（存储顺序为 大,小），零界行表示该区域无地图贴图。
 * 来源：WoWDBDefs definitions/WorldMapArea.dbd（BUILD 3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const WORLD_MAP_AREA_LAYOUT: DbcLayout = {
  name: 'WorldMapArea',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/WorldMapArea.dbd (BUILD 3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 11,
  recordSize: 44,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'MapID', type: 'uint32' },
    { name: 'AreaID', type: 'uint32' },
    { name: 'AreaName', type: 'string' },
    { name: 'Loc0', type: 'float' },
    { name: 'Loc1', type: 'float' },
    { name: 'Loc2', type: 'float' },
    { name: 'Loc3', type: 'float' },
    { name: 'Unk8', type: 'int32' },
    { name: 'Unk9', type: 'uint32' },
    { name: 'Unk10', type: 'uint32' },
  ],
};

export const WORLD_MAP_AREA_FIELDS = {
  ID: 0,
  MAP_ID: 1,
  AREA_ID: 2,
  AREA_NAME: 3,
  LOC0: 4,
  LOC1: 5,
  LOC2: 6,
  LOC3: 7,
} as const;

/**
 * DungeonMap.dbc（3.3.5.12340）列序；客户端服务端式单语言文件。
 * LocY_0/LocY_1 为该楼层的游戏 Y 轴范围、LocX_0/LocX_1 为 X 轴范围（Floor 从 1 起；与 WorldMapArea 相反，先小后大）。
 * 来源：WoWDBDefs definitions/DungeonMap.dbd（BUILD 3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const DUNGEON_MAP_LAYOUT: DbcLayout = {
  name: 'DungeonMap',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/DungeonMap.dbd (BUILD 3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 8,
  recordSize: 32,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'MapID', type: 'uint32' },
    { name: 'Floor', type: 'uint32' },
    { name: 'LocY_0', type: 'float' },
    { name: 'LocY_1', type: 'float' },
    { name: 'LocX_0', type: 'float' },
    { name: 'LocX_1', type: 'float' },
    { name: 'Unk7', type: 'uint32' },
  ],
};

export const DUNGEON_MAP_FIELDS = {
  ID: 0,
  MAP_ID: 1,
  FLOOR: 2,
  LOC_Y_0: 3,
  LOC_Y_1: 4,
  LOC_X_0: 5,
  LOC_X_1: 6,
} as const;

/**
 * FactionTemplate.dbc（3.3.5.12340）列序；客户端服务端式文件。
 * 掩码位：1 玩家组 / 2 联盟组 / 4 部落组 / 8 怪物组。
 * 来源：WoWDBDefs definitions/FactionTemplate.dbd（BUILD 0.9.1-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const FACTION_TEMPLATE_LAYOUT: DbcLayout = {
  name: 'FactionTemplate',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/FactionTemplate.dbd (BUILD 0.9.1-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 14,
  recordSize: 56,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Faction', type: 'uint32' },
    { name: 'FactionFlags', type: 'uint32' },
    { name: 'OurMask', type: 'uint32' },
    { name: 'FriendlyMask', type: 'uint32' },
    { name: 'HostileMask', type: 'uint32' },
    { name: 'EnemyFaction_1', type: 'uint32' },
    { name: 'EnemyFaction_2', type: 'uint32' },
    { name: 'EnemyFaction_3', type: 'uint32' },
    { name: 'EnemyFaction_4', type: 'uint32' },
    { name: 'FriendFaction_1', type: 'uint32' },
    { name: 'FriendFaction_2', type: 'uint32' },
    { name: 'FriendFaction_3', type: 'uint32' },
    { name: 'FriendFaction_4', type: 'uint32' },
  ],
};

export const FACTION_TEMPLATE_FIELDS = {
  ID: 0,
  FACTION: 1,
  OUR_MASK: 3,
  FRIENDLY_MASK: 4,
  HOSTILE_MASK: 5,
  ENEMY_FACTION_1: 6,
  FRIEND_FACTION_1: 10,
} as const;

/**
 * Faction.dbc（3.3.5.12340）列序。
 * 来源：WoWDBDefs definitions/Faction.dbd（BUILD 0.9.1-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const FACTION_LAYOUT: DbcLayout = {
  name: 'Faction',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Faction.dbd (BUILD 0.9.1-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 57,
  recordSize: 228,
  fields: [
    { name: 'ID', type: 'uint32' },
    /** 声望索引；玩家 / 野兽等为 -1 */
    { name: 'ReputationListID', type: 'int32' },
    { name: 'BaseRepRaceMask_1', type: 'uint32' },
    { name: 'BaseRepRaceMask_2', type: 'uint32' },
    { name: 'BaseRepRaceMask_3', type: 'uint32' },
    { name: 'BaseRepRaceMask_4', type: 'uint32' },
    { name: 'BaseRepClassMask_1', type: 'uint32' },
    { name: 'BaseRepClassMask_2', type: 'uint32' },
    { name: 'BaseRepClassMask_3', type: 'uint32' },
    { name: 'BaseRepClassMask_4', type: 'uint32' },
    { name: 'BaseRepValue_1', type: 'int32' },
    { name: 'BaseRepValue_2', type: 'int32' },
    { name: 'BaseRepValue_3', type: 'int32' },
    { name: 'BaseRepValue_4', type: 'int32' },
    { name: 'ReputationFlags_1', type: 'uint32' },
    { name: 'ReputationFlags_2', type: 'uint32' },
    { name: 'ReputationFlags_3', type: 'uint32' },
    { name: 'ReputationFlags_4', type: 'uint32' },
    { name: 'ParentFactionID', type: 'uint32' },
    { name: 'SpilloverRateIn', type: 'float' },
    { name: 'SpilloverRateOut', type: 'float' },
    { name: 'SpilloverMaxRankIn', type: 'uint32' },
    { name: 'ParentFactionCap', type: 'uint32' },
    ...locstringFields('Name_lang'),
    ...locstringFields('Description_lang'),
  ],
};

export const FACTION_FIELDS = {
  ID: 0,
  REPUTATION_LIST_ID: 1,
  PARENT_FACTION_ID: 18,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 27,
} as const;

/**
 * Lock.dbc（3.3.5.12340）列序；客户端服务端式文件，8 组 打开方式。
 * Type：0 无 / 1 物品 / 2 技能 / 3 法术；Index 为 LockType.dbc ID（技能或法术 ID）；Skill 为所需技能值。
 * 来源：WoWDBDefs definitions/Lock.dbd（BUILD 0.9.1-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const LOCK_LAYOUT: DbcLayout = {
  name: 'Lock',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Lock.dbd (BUILD 0.9.1-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 33,
  recordSize: 132,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...Array.from({ length: 8 }, (_, i) => ({ name: `Type_${i + 1}`, type: 'uint32' as const })),
    ...Array.from({ length: 8 }, (_, i) => ({ name: `Index_${i + 1}`, type: 'uint32' as const })),
    ...Array.from({ length: 8 }, (_, i) => ({ name: `Skill_${i + 1}`, type: 'uint32' as const })),
    ...Array.from({ length: 8 }, (_, i) => ({ name: `Action_${i + 1}`, type: 'uint32' as const })),
  ],
};

export const LOCK_FIELDS = {
  ID: 0,
  TYPE_1: 1,
  INDEX_1: 9,
  SKILL_1: 17,
} as const;

/**
 * LockType.dbc（3.3.5.12340）列序；客户端服务端式文件。
 * 来源：WoWDBDefs definitions/LockType.dbd（BUILD 0.9.1-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const LOCK_TYPE_LAYOUT: DbcLayout = {
  name: 'LockType',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/LockType.dbd (BUILD 0.9.1-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 53,
  recordSize: 212,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...locstringFields('Name_lang'),
    ...locstringFields('Verb_lang'),
    ...locstringFields('Cursor_lang'),
    { name: 'GlobalName', type: 'string' },
  ],
};

export const LOCK_TYPE_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 5,
} as const;

/**
 * ItemExtendedCost.dbc（3.3.5.12340）列序；客户端服务端式文件。
 * 来源：WoWDBDefs definitions/ItemExtendedCost.dbd（BUILD 0.9.1-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const ITEM_EXTENDED_COST_LAYOUT: DbcLayout = {
  name: 'ItemExtendedCost',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/ItemExtendedCost.dbd (BUILD 0.9.1-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 16,
  recordSize: 64,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'ReqHonorPoints', type: 'uint32' },
    { name: 'ReqArenaPoints', type: 'uint32' },
    { name: 'ReqArenaSlot', type: 'uint32' },
    ...Array.from({ length: 5 }, (_, i) => ({ name: `ReqItem_${i + 1}`, type: 'uint32' as const })),
    ...Array.from({ length: 5 }, (_, i) => ({
      name: `ReqItemCount_${i + 1}`,
      type: 'uint32' as const,
    })),
    { name: 'ReqPersonalArenaRating', type: 'uint32' },
    { name: 'PurchaseGroup', type: 'uint32' },
  ],
};

export const ITEM_EXTENDED_COST_FIELDS = {
  ID: 0,
  REQ_HONOR_POINTS: 1,
  REQ_ARENA_POINTS: 2,
  REQ_ARENA_SLOT: 3,
  REQ_ITEM_1: 4,
  REQ_ITEM_COUNT_1: 9,
  REQ_PERSONAL_ARENA_RATING: 14,
} as const;

/**
 * QuestXP.dbc（3.3.5.12340）：等级 → 10 档经验（RewardXPDifficulty 0 与 9 为 0）。
 * 来源：WoWDBDefs definitions/QuestXP.dbd（BUILD 3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const QUEST_XP_LAYOUT: DbcLayout = {
  name: 'QuestXP',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/QuestXP.dbd (BUILD 3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 11,
  recordSize: 44,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...Array.from({ length: 10 }, (_, i) => ({
      name: `Difficulty_${i + 1}`,
      type: 'int32' as const,
    })),
  ],
};

export const QUEST_XP_FIELDS = {
  ID: 0,
  /** RewardXPDifficulty 直接作下标（0–9） */
  DIFFICULTY_1: 1,
} as const;

/**
 * QuestFactionReward.dbc（3.3.5.12340）：ID 1 = 增益行、ID 2 = 损失行（存负数），
 * 10 档对应 RewardFactionValue ±0–9。来源同上 QuestFactionReward.dbd。
 */
export const QUEST_FACTION_REWARD_LAYOUT: DbcLayout = {
  name: 'QuestFactionReward',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/QuestFactionReward.dbd (BUILD 3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 11,
  recordSize: 44,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...Array.from({ length: 10 }, (_, i) => ({
      name: `Difficulty_${i + 1}`,
      type: 'int32' as const,
    })),
  ],
};

export const QUEST_FACTION_REWARD_FIELDS = {
  ID: 0,
  DIFFICULTY_1: 1,
} as const;

/** QuestSort.dbc（3.3.5.12340）：任务分类名；quest_template.QuestSortID 为负时取其相反数查本表 */
export const QUEST_SORT_LAYOUT: DbcLayout = {
  name: 'QuestSort',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/QuestSort.dbd (BUILD 3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 18,
  recordSize: 72,
  fields: [{ name: 'ID', type: 'uint32' }, ...locstringFields('SortName_lang')],
};

export const QUEST_SORT_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  SORT_NAME_ZH_CN: 5,
} as const;

/** QuestInfo.dbc（3.3.5.12340）：任务类型名（组队 / 团队 / 地下城 …） */
export const QUEST_INFO_LAYOUT: DbcLayout = {
  name: 'QuestInfo',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/QuestInfo.dbd (BUILD 3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 18,
  recordSize: 72,
  fields: [{ name: 'ID', type: 'uint32' }, ...locstringFields('InfoName_lang')],
};

export const QUEST_INFO_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  INFO_NAME_ZH_CN: 5,
} as const;
