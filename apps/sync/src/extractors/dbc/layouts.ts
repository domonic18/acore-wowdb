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
  MODEL_NAME_1: 1,
  MODEL_NAME_2: 2,
  MODEL_TEXTURE_1: 3,
  MODEL_TEXTURE_2: 4,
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
  MODEL_ID: 1,
  /** 指向 CreatureSoundData.dbc 的 ID（音效活动组），不是直接的声音 ID */
  SOUND_ID: 2,
  /** 非 0 表示人形角色模型（character/<race>/<gender>，无纹理差异），3D 模型管道跳过 */
  EXTENDED_DISPLAY_INFO_ID: 3,
  TEXTURE_VARIATION_1: 6,
  TEXTURE_VARIATION_2: 7,
  TEXTURE_VARIATION_3: 8,
  /** 头像图标名（裸名，如 `Spell_Nature_Web`），本服仅 138 行非空 */
  PORTRAIT_TEXTURE_NAME: 9,
  /** 指向 NPCSounds.dbc 的 ID（greeting / farewell / angry） */
  NPC_SOUND_ID: 12,
} as const;

/**
 * CreatureModelData.dbc（3.3.5.12340）列序。
 * 来源：WoWDBDefs definitions/CreatureModelData.dbd（BUILD 3.0.1.8815-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const CREATURE_MODEL_DATA_LAYOUT: DbcLayout = {
  name: 'CreatureModelData',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/CreatureModelData.dbd (BUILD 3.0.1.8815-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 28,
  recordSize: 112,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Flags', type: 'uint32' },
    { name: 'ModelPath', type: 'string' },
    { name: 'SizeClass', type: 'uint32' },
    { name: 'ModelScale', type: 'float' },
    { name: 'BloodID', type: 'uint32' },
    { name: 'FootprintTextureID', type: 'uint32' },
    { name: 'FootprintTextureLength', type: 'float' },
    { name: 'FootprintTextureWidth', type: 'float' },
    { name: 'FootprintParticleScale', type: 'float' },
    { name: 'FoleyMaterialID', type: 'uint32' },
    { name: 'FootstepShakeSize', type: 'uint32' },
    { name: 'DeathThudShakeSize', type: 'uint32' },
    { name: 'SoundID', type: 'uint32' },
    { name: 'CollisionWidth', type: 'float' },
    { name: 'CollisionHeight', type: 'float' },
    { name: 'MountHeight', type: 'float' },
    { name: 'GeoBoxMinX', type: 'float' },
    { name: 'GeoBoxMinY', type: 'float' },
    { name: 'GeoBoxMinZ', type: 'float' },
    { name: 'GeoBoxMaxX', type: 'float' },
    { name: 'GeoBoxMaxY', type: 'float' },
    { name: 'GeoBoxMaxZ', type: 'float' },
    { name: 'WorldEffectScale', type: 'float' },
    { name: 'AttachedEffectScale', type: 'float' },
    { name: 'MissileCollisionRadius', type: 'float' },
    { name: 'MissileCollisionPush', type: 'float' },
    { name: 'MissileCollisionRaise', type: 'float' },
  ],
};

export const CREATURE_MODEL_DATA_FIELDS = {
  ID: 0,
  MODEL_PATH: 2,
  MODEL_SCALE: 4,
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
  BASE_REP_RACE_MASK_1: 2,
  BASE_REP_VALUE_1: 10,
  REPUTATION_FLAGS_1: 14,
  PARENT_FACTION_ID: 18,
  SPILLOVER_RATE_IN: 19,
  SPILLOVER_RATE_OUT: 20,
  SPILLOVER_MAX_RANK_IN: 21,
  PARENT_FACTION_CAP: 22,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 27,
  DESCRIPTION_ZH_CN: 44,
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

/**
 * Spell.dbc（3.3.5.12340）列序；234 字段，locstring 为 16 个 locale 列 + 1 个 mask 列。
 * 仅 zhCN（locale 第 5 列）有值，法术英文名与英文描述在本服 DBC 中为空。
 * 来源：WoWDBDefs definitions/Spell.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const SPELL_LAYOUT: DbcLayout = {
  name: 'Spell',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Spell.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 234,
  recordSize: 936,
  fields: [
    { name: 'ID', type: 'int32' },
    { name: 'Category', type: 'int32' },
    { name: 'DispelType', type: 'int32' },
    { name: 'Mechanic', type: 'int32' },
    { name: 'Attributes', type: 'int32' },
    { name: 'AttributesEx', type: 'int32' },
    { name: 'AttributesExB', type: 'int32' },
    { name: 'AttributesExC', type: 'int32' },
    { name: 'AttributesExD', type: 'int32' },
    { name: 'AttributesExE', type: 'int32' },
    { name: 'AttributesExF', type: 'int32' },
    { name: 'AttributesExG', type: 'int32' },
    { name: 'ShapeshiftMask_1', type: 'int32' },
    { name: 'ShapeshiftMask_2', type: 'int32' },
    { name: 'ShapeshiftExclude_1', type: 'int32' },
    { name: 'ShapeshiftExclude_2', type: 'int32' },
    { name: 'Targets', type: 'int32' },
    { name: 'TargetCreatureType', type: 'int32' },
    { name: 'RequiresSpellFocus', type: 'int32' },
    { name: 'FacingCasterFlags', type: 'int32' },
    { name: 'CasterAuraState', type: 'int32' },
    { name: 'TargetAuraState', type: 'int32' },
    { name: 'ExcludeCasterAuraState', type: 'int32' },
    { name: 'ExcludeTargetAuraState', type: 'int32' },
    { name: 'CasterAuraSpell', type: 'int32' },
    { name: 'TargetAuraSpell', type: 'int32' },
    { name: 'ExcludeCasterAuraSpell', type: 'int32' },
    { name: 'ExcludeTargetAuraSpell', type: 'int32' },
    { name: 'CastingTimeIndex', type: 'int32' },
    { name: 'RecoveryTime', type: 'int32' },
    { name: 'CategoryRecoveryTime', type: 'int32' },
    { name: 'InterruptFlags', type: 'int32' },
    { name: 'AuraInterruptFlags', type: 'int32' },
    { name: 'ChannelInterruptFlags', type: 'int32' },
    { name: 'ProcTypeMask', type: 'int32' },
    { name: 'ProcChance', type: 'int32' },
    { name: 'ProcCharges', type: 'int32' },
    { name: 'MaxLevel', type: 'int32' },
    { name: 'BaseLevel', type: 'int32' },
    { name: 'SpellLevel', type: 'int32' },
    { name: 'DurationIndex', type: 'int32' },
    { name: 'PowerType', type: 'int32' },
    { name: 'ManaCost', type: 'int32' },
    { name: 'ManaCostPerLevel', type: 'int32' },
    { name: 'ManaPerSecond', type: 'int32' },
    { name: 'ManaPerSecondPerLevel', type: 'int32' },
    { name: 'RangeIndex', type: 'int32' },
    { name: 'Speed', type: 'float' },
    { name: 'ModalNextSpell', type: 'int32' },
    { name: 'CumulativeAura', type: 'int32' },
    { name: 'Totem_1', type: 'int32' },
    { name: 'Totem_2', type: 'int32' },
    { name: 'Reagent_1', type: 'int32' },
    { name: 'Reagent_2', type: 'int32' },
    { name: 'Reagent_3', type: 'int32' },
    { name: 'Reagent_4', type: 'int32' },
    { name: 'Reagent_5', type: 'int32' },
    { name: 'Reagent_6', type: 'int32' },
    { name: 'Reagent_7', type: 'int32' },
    { name: 'Reagent_8', type: 'int32' },
    { name: 'ReagentCount_1', type: 'int32' },
    { name: 'ReagentCount_2', type: 'int32' },
    { name: 'ReagentCount_3', type: 'int32' },
    { name: 'ReagentCount_4', type: 'int32' },
    { name: 'ReagentCount_5', type: 'int32' },
    { name: 'ReagentCount_6', type: 'int32' },
    { name: 'ReagentCount_7', type: 'int32' },
    { name: 'ReagentCount_8', type: 'int32' },
    { name: 'EquippedItemClass', type: 'int32' },
    { name: 'EquippedItemSubclass', type: 'int32' },
    { name: 'EquippedItemInvTypes', type: 'int32' },
    { name: 'Effect_1', type: 'int32' },
    { name: 'Effect_2', type: 'int32' },
    { name: 'Effect_3', type: 'int32' },
    { name: 'EffectDieSides_1', type: 'int32' },
    { name: 'EffectDieSides_2', type: 'int32' },
    { name: 'EffectDieSides_3', type: 'int32' },
    { name: 'EffectRealPointsPerLevel_1', type: 'float' },
    { name: 'EffectRealPointsPerLevel_2', type: 'float' },
    { name: 'EffectRealPointsPerLevel_3', type: 'float' },
    { name: 'EffectBasePoints_1', type: 'int32' },
    { name: 'EffectBasePoints_2', type: 'int32' },
    { name: 'EffectBasePoints_3', type: 'int32' },
    { name: 'EffectMechanic_1', type: 'int32' },
    { name: 'EffectMechanic_2', type: 'int32' },
    { name: 'EffectMechanic_3', type: 'int32' },
    { name: 'ImplicitTargetA_1', type: 'int32' },
    { name: 'ImplicitTargetA_2', type: 'int32' },
    { name: 'ImplicitTargetA_3', type: 'int32' },
    { name: 'ImplicitTargetB_1', type: 'int32' },
    { name: 'ImplicitTargetB_2', type: 'int32' },
    { name: 'ImplicitTargetB_3', type: 'int32' },
    { name: 'EffectRadiusIndex_1', type: 'int32' },
    { name: 'EffectRadiusIndex_2', type: 'int32' },
    { name: 'EffectRadiusIndex_3', type: 'int32' },
    { name: 'EffectAura_1', type: 'int32' },
    { name: 'EffectAura_2', type: 'int32' },
    { name: 'EffectAura_3', type: 'int32' },
    { name: 'EffectAuraPeriod_1', type: 'int32' },
    { name: 'EffectAuraPeriod_2', type: 'int32' },
    { name: 'EffectAuraPeriod_3', type: 'int32' },
    { name: 'EffectAmplitude_1', type: 'float' },
    { name: 'EffectAmplitude_2', type: 'float' },
    { name: 'EffectAmplitude_3', type: 'float' },
    { name: 'EffectChainTargets_1', type: 'int32' },
    { name: 'EffectChainTargets_2', type: 'int32' },
    { name: 'EffectChainTargets_3', type: 'int32' },
    { name: 'EffectItemType_1', type: 'int32' },
    { name: 'EffectItemType_2', type: 'int32' },
    { name: 'EffectItemType_3', type: 'int32' },
    { name: 'EffectMiscValue_1', type: 'int32' },
    { name: 'EffectMiscValue_2', type: 'int32' },
    { name: 'EffectMiscValue_3', type: 'int32' },
    { name: 'EffectMiscValueB_1', type: 'int32' },
    { name: 'EffectMiscValueB_2', type: 'int32' },
    { name: 'EffectMiscValueB_3', type: 'int32' },
    { name: 'EffectTriggerSpell_1', type: 'int32' },
    { name: 'EffectTriggerSpell_2', type: 'int32' },
    { name: 'EffectTriggerSpell_3', type: 'int32' },
    { name: 'EffectPointsPerCombo_1', type: 'float' },
    { name: 'EffectPointsPerCombo_2', type: 'float' },
    { name: 'EffectPointsPerCombo_3', type: 'float' },
    { name: 'EffectSpellClassMaskA_1', type: 'int32' },
    { name: 'EffectSpellClassMaskA_2', type: 'int32' },
    { name: 'EffectSpellClassMaskA_3', type: 'int32' },
    { name: 'EffectSpellClassMaskB_1', type: 'int32' },
    { name: 'EffectSpellClassMaskB_2', type: 'int32' },
    { name: 'EffectSpellClassMaskB_3', type: 'int32' },
    { name: 'EffectSpellClassMaskC_1', type: 'int32' },
    { name: 'EffectSpellClassMaskC_2', type: 'int32' },
    { name: 'EffectSpellClassMaskC_3', type: 'int32' },
    { name: 'SpellVisualID_1', type: 'int32' },
    { name: 'SpellVisualID_2', type: 'int32' },
    { name: 'SpellIconID', type: 'int32' },
    { name: 'ActiveIconID', type: 'int32' },
    { name: 'SpellPriority', type: 'int32' },
    { name: 'Name_lang_1', type: 'string' },
    { name: 'Name_lang_2', type: 'string' },
    { name: 'Name_lang_3', type: 'string' },
    { name: 'Name_lang_4', type: 'string' },
    { name: 'Name_lang_5', type: 'string' },
    { name: 'Name_lang_6', type: 'string' },
    { name: 'Name_lang_7', type: 'string' },
    { name: 'Name_lang_8', type: 'string' },
    { name: 'Name_lang_9', type: 'string' },
    { name: 'Name_lang_10', type: 'string' },
    { name: 'Name_lang_11', type: 'string' },
    { name: 'Name_lang_12', type: 'string' },
    { name: 'Name_lang_13', type: 'string' },
    { name: 'Name_lang_14', type: 'string' },
    { name: 'Name_lang_15', type: 'string' },
    { name: 'Name_lang_16', type: 'string' },
    { name: 'Name_lang_mask', type: 'uint32' },
    { name: 'NameSubtext_lang_1', type: 'string' },
    { name: 'NameSubtext_lang_2', type: 'string' },
    { name: 'NameSubtext_lang_3', type: 'string' },
    { name: 'NameSubtext_lang_4', type: 'string' },
    { name: 'NameSubtext_lang_5', type: 'string' },
    { name: 'NameSubtext_lang_6', type: 'string' },
    { name: 'NameSubtext_lang_7', type: 'string' },
    { name: 'NameSubtext_lang_8', type: 'string' },
    { name: 'NameSubtext_lang_9', type: 'string' },
    { name: 'NameSubtext_lang_10', type: 'string' },
    { name: 'NameSubtext_lang_11', type: 'string' },
    { name: 'NameSubtext_lang_12', type: 'string' },
    { name: 'NameSubtext_lang_13', type: 'string' },
    { name: 'NameSubtext_lang_14', type: 'string' },
    { name: 'NameSubtext_lang_15', type: 'string' },
    { name: 'NameSubtext_lang_16', type: 'string' },
    { name: 'NameSubtext_lang_mask', type: 'uint32' },
    { name: 'Description_lang_1', type: 'string' },
    { name: 'Description_lang_2', type: 'string' },
    { name: 'Description_lang_3', type: 'string' },
    { name: 'Description_lang_4', type: 'string' },
    { name: 'Description_lang_5', type: 'string' },
    { name: 'Description_lang_6', type: 'string' },
    { name: 'Description_lang_7', type: 'string' },
    { name: 'Description_lang_8', type: 'string' },
    { name: 'Description_lang_9', type: 'string' },
    { name: 'Description_lang_10', type: 'string' },
    { name: 'Description_lang_11', type: 'string' },
    { name: 'Description_lang_12', type: 'string' },
    { name: 'Description_lang_13', type: 'string' },
    { name: 'Description_lang_14', type: 'string' },
    { name: 'Description_lang_15', type: 'string' },
    { name: 'Description_lang_16', type: 'string' },
    { name: 'Description_lang_mask', type: 'uint32' },
    { name: 'AuraDescription_lang_1', type: 'string' },
    { name: 'AuraDescription_lang_2', type: 'string' },
    { name: 'AuraDescription_lang_3', type: 'string' },
    { name: 'AuraDescription_lang_4', type: 'string' },
    { name: 'AuraDescription_lang_5', type: 'string' },
    { name: 'AuraDescription_lang_6', type: 'string' },
    { name: 'AuraDescription_lang_7', type: 'string' },
    { name: 'AuraDescription_lang_8', type: 'string' },
    { name: 'AuraDescription_lang_9', type: 'string' },
    { name: 'AuraDescription_lang_10', type: 'string' },
    { name: 'AuraDescription_lang_11', type: 'string' },
    { name: 'AuraDescription_lang_12', type: 'string' },
    { name: 'AuraDescription_lang_13', type: 'string' },
    { name: 'AuraDescription_lang_14', type: 'string' },
    { name: 'AuraDescription_lang_15', type: 'string' },
    { name: 'AuraDescription_lang_16', type: 'string' },
    { name: 'AuraDescription_lang_mask', type: 'uint32' },
    { name: 'ManaCostPct', type: 'int32' },
    { name: 'StartRecoveryCategory', type: 'int32' },
    { name: 'StartRecoveryTime', type: 'int32' },
    { name: 'MaxTargetLevel', type: 'int32' },
    { name: 'SpellClassSet', type: 'int32' },
    { name: 'SpellClassMask_1', type: 'int32' },
    { name: 'SpellClassMask_2', type: 'int32' },
    { name: 'SpellClassMask_3', type: 'int32' },
    { name: 'MaxTargets', type: 'int32' },
    { name: 'DefenseType', type: 'int32' },
    { name: 'PreventionType', type: 'int32' },
    { name: 'StanceBarOrder', type: 'int32' },
    { name: 'EffectChainAmplitude_1', type: 'float' },
    { name: 'EffectChainAmplitude_2', type: 'float' },
    { name: 'EffectChainAmplitude_3', type: 'float' },
    { name: 'MinFactionID', type: 'int32' },
    { name: 'MinReputation', type: 'int32' },
    { name: 'RequiredAuraVision', type: 'int32' },
    { name: 'RequiredTotemCategoryID_1', type: 'int32' },
    { name: 'RequiredTotemCategoryID_2', type: 'int32' },
    { name: 'RequiredAreasID', type: 'int32' },
    { name: 'SchoolMask', type: 'int32' },
    { name: 'RuneCostID', type: 'int32' },
    { name: 'SpellMissileID', type: 'int32' },
    { name: 'PowerDisplayID', type: 'int32' },
    { name: 'EffectBonusCoefficient_1', type: 'float' },
    { name: 'EffectBonusCoefficient_2', type: 'float' },
    { name: 'EffectBonusCoefficient_3', type: 'float' },
    { name: 'DescriptionVariablesID', type: 'int32' },
    { name: 'Difficulty', type: 'int32' },
  ],
};

export const SPELL_FIELDS = {
  ID: 0,
  CATEGORY: 1,
  DISPEL_TYPE: 2,
  MECHANIC: 3,
  ATTRIBUTES: 4,
  ATTRIBUTES_EX: 5,
  ATTRIBUTES_EX_B: 6,
  ATTRIBUTES_EX_C: 7,
  ATTRIBUTES_EX_D: 8,
  ATTRIBUTES_EX_E: 9,
  ATTRIBUTES_EX_F: 10,
  ATTRIBUTES_EX_G: 11,
  CASTING_TIME_INDEX: 28,
  RECOVERY_TIME: 29,
  CATEGORY_RECOVERY_TIME: 30,
  PROC_TYPE_MASK: 34,
  PROC_CHANCE: 35,
  PROC_CHARGES: 36,
  MAX_LEVEL: 37,
  BASE_LEVEL: 38,
  SPELL_LEVEL: 39,
  DURATION_INDEX: 40,
  POWER_TYPE: 41,
  MANA_COST: 42,
  MANA_COST_PER_LEVEL: 43,
  MANA_PER_SECOND: 44,
  MANA_PER_SECOND_PER_LEVEL: 45,
  RANGE_INDEX: 46,
  SPEED: 47,
  /** 可叠加层数（`$u`） */
  STACK_AMOUNT: 49,
  /** 施法工具（图腾 / 魔杖等），0 无 */
  TOTEM_1: 50,
  TOTEM_2: 51,
  REAGENT_1: 52,
  REAGENT_COUNT_1: 60,
  EQUIPPED_ITEM_CLASS: 68,
  EQUIPPED_ITEM_SUBCLASS: 69,
  EQUIPPED_ITEM_INV_TYPES: 70,
  EFFECT_1: 71,
  EFFECT_DIE_SIDES_1: 74,
  EFFECT_REAL_POINTS_PER_LEVEL_1: 77,
  EFFECT_BASE_POINTS_1: 80,
  EFFECT_MECHANIC_1: 83,
  IMPLICIT_TARGET_A_1: 86,
  IMPLICIT_TARGET_B_1: 89,
  EFFECT_RADIUS_INDEX_1: 92,
  EFFECT_AURA_1: 95,
  EFFECT_AURA_PERIOD_1: 98,
  EFFECT_AMPLITUDE_1: 101,
  EFFECT_CHAIN_TARGETS_1: 104,
  EFFECT_ITEM_TYPE_1: 107,
  EFFECT_MISC_VALUE_1: 110,
  EFFECT_MISC_VALUE_B_1: 113,
  EFFECT_TRIGGER_SPELL_1: 116,
  EFFECT_POINTS_PER_COMBO_1: 119,
  SPELL_ICON_ID: 133,
  ACTIVE_ICON_ID: 134,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 140,
  NAME_SUBTEXT_ZH_CN: 157,
  DESCRIPTION_ZH_CN: 174,
  AURA_DESCRIPTION_ZH_CN: 191,
  MANA_COST_PCT: 204,
  START_RECOVERY_CATEGORY: 205,
  START_RECOVERY_TIME: 206,
  MAX_TARGET_LEVEL: 207,
  SPELL_CLASS_SET: 208,
  MAX_TARGETS: 212,
  DEFENSE_TYPE: 213,
  PREVENTION_TYPE: 214,
  REQUIRED_AREAS_ID: 224,
  SCHOOL_MASK: 225,
  RUNE_COST_ID: 226,
  SPELL_MISSILE_ID: 227,
  POWER_DISPLAY_ID: 228,
  EFFECT_BONUS_COEFFICIENT_1: 229,
  DESCRIPTION_VARIABLES_ID: 232,
  DIFFICULTY: 233,
  /** 两组法术视觉（SpellVisual.dbc ID）；0 表示未配置 */
  SPELL_VISUAL_ID_1: 131,
  SPELL_VISUAL_ID_2: 132,
} as const;

/** SpellIcon.dbc（3.3.5.12340）：图标 ID → `Interface\Icons\<Name>` 贴图路径 */
export const SPELL_ICON_LAYOUT: DbcLayout = {
  name: 'SpellIcon',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellIcon.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 2,
  recordSize: 8,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'TextureFilename', type: 'string' },
  ],
};

export const SPELL_ICON_FIELDS = {
  ID: 0,
  TEXTURE_FILENAME: 1,
} as const;

/** SpellCastTimes.dbc（3.3.5.12340）：Base 为毫秒，PerLevel 为每级增量，Min 为下限 */
export const SPELL_CAST_TIMES_LAYOUT: DbcLayout = {
  name: 'SpellCastTimes',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellCastTimes.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 4,
  recordSize: 16,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Base', type: 'int32' },
    { name: 'PerLevel', type: 'int32' },
    { name: 'Min', type: 'int32' },
  ],
};

export const SPELL_CAST_TIMES_FIELDS = {
  ID: 0,
  BASE: 1,
  PER_LEVEL: 2,
  MIN: 3,
} as const;

/**
 * SpellDuration.dbc（3.3.5.12340）：Duration / DurationPerLevel / MaxDuration 均为毫秒。
 * DurationPerLevel > 0 的行按 MaxDuration 封顶（Duration 列可能是 3 亿级的占位值）。
 */
export const SPELL_DURATION_LAYOUT: DbcLayout = {
  name: 'SpellDuration',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellDuration.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 4,
  recordSize: 16,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Duration', type: 'int32' },
    { name: 'DurationPerLevel', type: 'int32' },
    { name: 'MaxDuration', type: 'int32' },
  ],
};

export const SPELL_DURATION_FIELDS = {
  ID: 0,
  DURATION: 1,
  DURATION_PER_LEVEL: 2,
  MAX_DURATION: 3,
} as const;

/** SpellRadius.dbc（3.3.5.12340）：半径（码），RadiusPerLevel > 0 时以 RadiusMax 封顶 */
export const SPELL_RADIUS_LAYOUT: DbcLayout = {
  name: 'SpellRadius',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellRadius.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 4,
  recordSize: 16,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Radius', type: 'float' },
    { name: 'RadiusPerLevel', type: 'float' },
    { name: 'RadiusMax', type: 'float' },
  ],
};

export const SPELL_RADIUS_FIELDS = {
  ID: 0,
  RADIUS: 1,
  RADIUS_PER_LEVEL: 2,
  RADIUS_MAX: 3,
} as const;

/**
 * SpellRange.dbc（3.3.5.12340）：RangeMin / RangeMax 各 2 列（_1 为施法者→目标，_2 为目标→施法者）。
 * 来源：WoWDBDefs definitions/SpellRange.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const SPELL_RANGE_LAYOUT: DbcLayout = {
  name: 'SpellRange',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellRange.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 40,
  recordSize: 160,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'RangeMin_1', type: 'float' },
    { name: 'RangeMin_2', type: 'float' },
    { name: 'RangeMax_1', type: 'float' },
    { name: 'RangeMax_2', type: 'float' },
    { name: 'Flags', type: 'uint32' },
    ...locstringFields('DisplayName_lang'),
    ...locstringFields('DisplayNameShort_lang'),
  ],
};

export const SPELL_RANGE_FIELDS = {
  ID: 0,
  RANGE_MIN_1: 1,
  RANGE_MIN_2: 2,
  RANGE_MAX_1: 3,
  RANGE_MAX_2: 4,
  FLAGS: 5,
  /** locale index 4 = zhCN */
  DISPLAY_NAME_ZH_CN: 10,
  DISPLAY_NAME_SHORT_ZH_CN: 27,
} as const;

/** SpellMechanic.dbc（3.3.5.12340）：机制名（魅惑 / 昏迷 / 定身 …） */
export const SPELL_MECHANIC_LAYOUT: DbcLayout = {
  name: 'SpellMechanic',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellMechanic.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 18,
  recordSize: 72,
  fields: [{ name: 'ID', type: 'uint32' }, ...locstringFields('Name_lang')],
};

export const SPELL_MECHANIC_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 5,
} as const;

/**
 * SpellDispelType.dbc（3.3.5.12340）：驱散类型名 + 末三列 Mask / ImmunityPossible / InternalName。
 * InternalName 为英文（Magic / Curse / Disease / Poison），本服唯一带英文名的法术类 DBC。
 */
export const SPELL_DISPEL_TYPE_LAYOUT: DbcLayout = {
  name: 'SpellDispelType',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellDispelType.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 21,
  recordSize: 84,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...locstringFields('Name_lang'),
    { name: 'Mask', type: 'uint32' },
    { name: 'ImmunityPossible', type: 'uint32' },
    { name: 'InternalName', type: 'string' },
  ],
};

export const SPELL_DISPEL_TYPE_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 5,
  MASK: 18,
  IMMUNITY_POSSIBLE: 19,
  INTERNAL_NAME: 20,
} as const;

/** SpellDifficulty.dbc（3.3.5.12340）：法术 → 普通 / 英雄 / 25 人 / 25 人英雄 四档变体法术 ID */
export const SPELL_DIFFICULTY_LAYOUT: DbcLayout = {
  name: 'SpellDifficulty',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellDifficulty.dbd (BUILD 3.3.0.10958-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 5,
  recordSize: 20,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...Array.from({ length: 4 }, (_, i) => ({
      name: `DifficultySpellID_${i + 1}`,
      type: 'uint32' as const,
    })),
  ],
};

export const SPELL_DIFFICULTY_FIELDS = {
  ID: 0,
  DIFFICULTY_SPELL_ID_1: 1,
} as const;

/** SpellDescriptionVariables.dbc（3.3.5.12340）：`$<name>=...` 文本变量表，供描述里的 `$<name>` 引用 */
export const SPELL_DESCRIPTION_VARIABLES_LAYOUT: DbcLayout = {
  name: 'SpellDescriptionVariables',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellDescriptionVariables.dbd (BUILD 3.2.0.10192-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 2,
  recordSize: 8,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Variables', type: 'string' },
  ],
};

export const SPELL_DESCRIPTION_VARIABLES_FIELDS = {
  ID: 0,
  VARIABLES: 1,
} as const;

/**
 * SkillLine.dbc（3.3.5.12340）：专业 / 辅助技能 / 武器技能等技能线。
 * CategoryID：6 武器 / 7 职业 / 9 辅助技能 / 11 专业。
 * 来源：WoWDBDefs definitions/SkillLine.dbd（BUILD 3.0.1.8391-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const SKILL_LINE_LAYOUT: DbcLayout = {
  name: 'SkillLine',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SkillLine.dbd (BUILD 3.0.1.8391-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 56,
  recordSize: 224,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'CategoryID', type: 'uint32' },
    { name: 'SkillCostsID', type: 'uint32' },
    ...locstringFields('DisplayName_lang'),
    ...locstringFields('Description_lang'),
    { name: 'SpellIconID', type: 'uint32' },
    ...locstringFields('AlternateVerb_lang'),
    { name: 'CanLink', type: 'uint32' },
  ],
};

export const SKILL_LINE_FIELDS = {
  ID: 0,
  CATEGORY_ID: 1,
  /** locale index 4 = zhCN */
  DISPLAY_NAME_ZH_CN: 7,
  DESCRIPTION_ZH_CN: 24,
  SPELL_ICON_ID: 37,
  ALTERNATE_VERB_ZH_CN: 42,
  CAN_LINK: 55,
} as const;

/**
 * SkillLineAbility.dbc（3.3.5.12340）：技能线 ↔ 法术关系，含学习等级与制造配方的黄 / 绿 / 灰阈值。
 * AcquireMethod：0 无 / 1 训练师 / 2 自动 / 3 技能书（`item_template` 触发法术）。
 */
export const SKILL_LINE_ABILITY_LAYOUT: DbcLayout = {
  name: 'SkillLineAbility',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SkillLineAbility.dbd (BUILD 3.0.1.8788-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 14,
  recordSize: 56,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'SkillLine', type: 'uint32' },
    { name: 'Spell', type: 'uint32' },
    { name: 'RaceMask', type: 'uint32' },
    { name: 'ClassMask', type: 'uint32' },
    { name: 'ExcludeRace', type: 'uint32' },
    { name: 'ExcludeClass', type: 'uint32' },
    { name: 'MinSkillLineRank', type: 'uint32' },
    { name: 'SupercededBySpell', type: 'uint32' },
    { name: 'AcquireMethod', type: 'uint32' },
    { name: 'TrivialSkillLineRankHigh', type: 'uint32' },
    { name: 'TrivialSkillLineRankLow', type: 'uint32' },
    { name: 'CharacterPoints_1', type: 'uint32' },
    { name: 'CharacterPoints_2', type: 'uint32' },
  ],
};

export const SKILL_LINE_ABILITY_FIELDS = {
  ID: 0,
  SKILL_LINE: 1,
  SPELL: 2,
  RACE_MASK: 3,
  CLASS_MASK: 4,
  EXCLUDE_RACE: 5,
  EXCLUDE_CLASS: 6,
  MIN_SKILL_LINE_RANK: 7,
  SUPERCEDED_BY_SPELL: 8,
  ACQUIRE_METHOD: 9,
  TRIVIAL_SKILL_LINE_RANK_HIGH: 10,
  TRIVIAL_SKILL_LINE_RANK_LOW: 11,
  CHARACTER_POINTS_1: 12,
} as const;

/** GlyphProperties.dbc（3.3.5.12340）：雕文 → 法术 + 插槽掩码 + 图标 */
export const GLYPH_PROPERTIES_LAYOUT: DbcLayout = {
  name: 'GlyphProperties',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/GlyphProperties.dbd (BUILD 3.0.1.8622-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 4,
  recordSize: 16,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'SpellID', type: 'uint32' },
    { name: 'GlyphSlotFlags', type: 'uint32' },
    { name: 'SpellIconID', type: 'uint32' },
  ],
};

export const GLYPH_PROPERTIES_FIELDS = {
  ID: 0,
  SPELL_ID: 1,
  GLYPH_SLOT_FLAGS: 2,
  SPELL_ICON_ID: 3,
} as const;

/**
 * Talent.dbc（3.3.5.12340）列序。
 * 来源：WoWDBDefs definitions/Talent.dbd（BUILD 3.0.1.8622-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const TALENT_LAYOUT: DbcLayout = {
  name: 'Talent',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Talent.dbd (BUILD 3.0.1.8622-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 23,
  recordSize: 92,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'TabID', type: 'uint32' },
    { name: 'TierID', type: 'uint32' },
    { name: 'ColumnIndex', type: 'uint32' },
    ...Array.from({ length: 9 }, (_, i) => ({
      name: `SpellRank_${i + 1}`,
      type: 'uint32' as const,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      name: `PrereqTalent_${i + 1}`,
      type: 'uint32' as const,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      name: `PrereqRank_${i + 1}`,
      type: 'uint32' as const,
    })),
    { name: 'Flags', type: 'uint32' },
    { name: 'RequiredSpellID', type: 'uint32' },
    { name: 'CategoryMask_1', type: 'uint32' },
    { name: 'CategoryMask_2', type: 'uint32' },
  ],
};

export const TALENT_FIELDS = {
  ID: 0,
  TAB_ID: 1,
  TIER_ID: 2,
  COLUMN_INDEX: 3,
  SPELL_RANK_1: 4,
  PREREQ_TALENT_1: 13,
  PREREQ_RANK_1: 16,
  FLAGS: 19,
} as const;

/**
 * TalentTab.dbc（3.3.5.12340）列序。
 * 来源：WoWDBDefs definitions/TalentTab.dbd（BUILD 3.0.1.8622-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const TALENT_TAB_LAYOUT: DbcLayout = {
  name: 'TalentTab',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/TalentTab.dbd (BUILD 3.0.1.8622-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 24,
  recordSize: 96,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...locstringFields('Name_lang'),
    { name: 'SpellIconID', type: 'uint32' },
    { name: 'RaceMask', type: 'uint32' },
    { name: 'ClassMask', type: 'uint32' },
    { name: 'CategoryEnumID', type: 'uint32' },
    { name: 'OrderIndex', type: 'uint32' },
    { name: 'BackgroundFile', type: 'string' },
  ],
};

export const TALENT_TAB_FIELDS = {
  ID: 0,
  NAME_ZH_CN: 5,
  SPELL_ICON_ID: 18,
  CLASS_MASK: 20,
  ORDER_INDEX: 22,
  BACKGROUND_FILE: 23,
} as const;

/**
 * GlyphSlot.dbc（3.3.5.12340）列序；TypeFlags 与 GlyphProperties.GlyphSlotFlags 匹配（0 大型 / 1 小型）。
 * 来源：WoWDBDefs definitions/GlyphSlot.dbd（BUILD 3.0.1.8770-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const GLYPH_SLOT_LAYOUT: DbcLayout = {
  name: 'GlyphSlot',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/GlyphSlot.dbd (BUILD 3.0.1.8770-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 3,
  recordSize: 12,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Type', type: 'uint32' },
    { name: 'Tooltip', type: 'string' },
  ],
};

export const GLYPH_SLOT_FIELDS = {
  ID: 0,
  TYPE: 1,
} as const;

/** SkillLineCategory.dbc（3.3.5.12340）：技能线分类（职业 / 专业 / 坐骑 …），SkillLine.CategoryID 引用其 ID */
export const SKILL_LINE_CATEGORY_LAYOUT: DbcLayout = {
  name: 'SkillLineCategory',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SkillLineCategory.dbd (BUILD 3.0.1.8391-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 19,
  recordSize: 76,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...locstringFields('Name_lang'),
    { name: 'SortIndex', type: 'uint32' },
  ],
};

export const SKILL_LINE_CATEGORY_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 5,
  SORT_INDEX: 18,
} as const;

/**
 * ItemSet.dbc（3.3.5.12340）：物品套装——17 个部件物品 ID、8 组套装加成（法术 + 需求件数）、所需技能。
 * 来源：WoWDBDefs definitions/ItemSet.dbd（BUILD 3.0.1.8391-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const ITEM_SET_LAYOUT: DbcLayout = {
  name: 'ItemSet',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/ItemSet.dbd (BUILD 3.0.1.8391-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 53,
  recordSize: 212,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...locstringFields('Name_lang'),
    ...Array.from({ length: 17 }, (_, i) => ({ name: `ItemID_${i + 1}`, type: 'uint32' as const })),
    ...Array.from({ length: 8 }, (_, i) => ({ name: `Bonus_${i + 1}`, type: 'uint32' as const })),
    ...Array.from({ length: 8 }, (_, i) => ({
      name: `BonusThreshold_${i + 1}`,
      type: 'uint32' as const,
    })),
    { name: 'RequiredSkillID', type: 'uint32' },
    { name: 'RequiredSkillLevel', type: 'uint32' },
  ],
};

export const ITEM_SET_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 5,
  ITEM_ID_1: 18,
  ITEM_SLOTS: 17,
  BONUS_1: 35,
  BONUS_THRESHOLD_1: 43,
  BONUS_SLOTS: 8,
  REQUIRED_SKILL_ID: 51,
  REQUIRED_SKILL_LEVEL: 52,
} as const;

/**
 * SpellItemEnchantment.dbc（3.3.5.12340）列序。
 * 物品 `socketBonusSpellId`、`spell` 附魔槽与浮窗 `ench` 参数指向的都是本表 ID（不是 Spell.dbc）；
 * Src_itemID 非零的行是宝石 / 附魔物品对应的名称行，供浮窗把「附魔 #ID」「镶孔奖励」占位还原为名称。
 * EffectPointsMin / Max 按有符号读（本服样本 1 `石化 3` / 2686 `+8 力量` / 3741 `+34招架等级` 与 .dbd 核对一致）。
 * 来源：WoWDBDefs definitions/SpellItemEnchantment.dbd（BUILD 3.1.0.9767-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const SPELL_ITEM_ENCHANTMENT_LAYOUT: DbcLayout = {
  name: 'SpellItemEnchantment',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/SpellItemEnchantment.dbd (BUILD 3.1.0.9767-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 38,
  recordSize: 152,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Charges', type: 'int32' },
    ...Array.from({ length: 3 }, (_, i) => ({ name: `Effect_${i + 1}`, type: 'uint32' as const })),
    ...Array.from({ length: 3 }, (_, i) => ({
      name: `EffectPointsMin_${i + 1}`,
      type: 'int32' as const,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      name: `EffectPointsMax_${i + 1}`,
      type: 'int32' as const,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      name: `EffectArg_${i + 1}`,
      type: 'uint32' as const,
    })),
    ...locstringFields('Name_lang'),
    { name: 'ItemVisual', type: 'uint32' },
    { name: 'Flags', type: 'uint32' },
    { name: 'Src_itemID', type: 'uint32' },
    { name: 'Condition_ID', type: 'uint32' },
    { name: 'RequiredSkillID', type: 'uint32' },
    { name: 'RequiredSkillRank', type: 'uint32' },
    { name: 'MinLevel', type: 'uint32' },
  ],
};

export const SPELL_ITEM_ENCHANTMENT_FIELDS = {
  ID: 0,
  CHARGES: 1,
  EFFECT_1: 2,
  EFFECT_POINTS_MIN_1: 5,
  EFFECT_POINTS_MAX_1: 8,
  EFFECT_ARG_1: 11,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 18,
  ITEM_VISUAL: 31,
  FLAGS: 32,
  SRC_ITEM_ID: 33,
  CONDITION_ID: 34,
  REQUIRED_SKILL_ID: 35,
  REQUIRED_SKILL_RANK: 36,
  MIN_LEVEL: 37,
  EFFECT_SLOTS: 3,
} as const;

/**
 * Achievement.dbc（本服 zhCN 展开版 62 字段）。
 * Faction：-1 双方 / 0 部落 / 1 联盟；Superceded 指向被本成就替代的旧成就（同一系列的前一版本）。
 * IconID：SpellIcon.dbc 索引（实测 1,730 / 1,817 命中；未命中与 4 条 0 值的成就图标留空）。
 * 来源：WoWDBDefs definitions/Achievement.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const ACHIEVEMENT_LAYOUT: DbcLayout = {
  name: 'Achievement',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Achievement.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 62,
  recordSize: 248,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Faction', type: 'int32' },
    { name: 'MapID', type: 'int32' },
    { name: 'Superceded', type: 'uint32' },
    ...locstringFields('Description_lang'),
    ...locstringFields('Title_lang'),
    { name: 'Category', type: 'uint32' },
    { name: 'Points', type: 'uint32' },
    { name: 'UIOrder', type: 'uint32' },
    { name: 'Flags', type: 'uint32' },
    { name: 'IconID', type: 'uint32' },
    ...locstringFields('Reward_lang'),
    { name: 'MinimumCriteria', type: 'uint32' },
    { name: 'SharesCriteria', type: 'uint32' },
  ],
};

export const ACHIEVEMENT_FIELDS = {
  ID: 0,
  FACTION: 1,
  MAP_ID: 2,
  SUPERCEDED: 3,
  /** locale index 4 = zhCN */
  DESCRIPTION_ZH_CN: 8,
  TITLE_ZH_CN: 25,
  CATEGORY: 38,
  POINTS: 39,
  UI_ORDER: 40,
  FLAGS: 41,
  /** SpellIcon.dbc 索引 */
  ICON_ID: 42,
  REWARD_ZH_CN: 47,
  MINIMUM_CRITERIA: 60,
  SHARES_CRITERIA: 61,
} as const;

/** Achievement_Category.dbc（3.3.5.12340）：成就分类树，ParentID = -1 为根分类 */
export const ACHIEVEMENT_CATEGORY_LAYOUT: DbcLayout = {
  name: 'Achievement_Category',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Achievement_Category.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 20,
  recordSize: 80,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'ParentID', type: 'int32' },
    ...locstringFields('Name_lang'),
    { name: 'SortIndex', type: 'uint32' },
  ],
};

export const ACHIEVEMENT_CATEGORY_FIELDS = {
  ID: 0,
  PARENT_ID: 1,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 6,
  SORT_INDEX: 19,
} as const;

/**
 * Achievement_Criteria.dbc（3.3.5.12340）：referredAchievement → Achievement.ID；Asset 按 Type 释义
 * （击杀生物 ID / 拾取物品 ID / 施放法术 ID …）。`uiOrder` 为同一成就内从 1 起的显示序（按本服文件核对）。
 * 来源：WoWDBDefs definitions/Achievement_Criteria.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const ACHIEVEMENT_CRITERIA_LAYOUT: DbcLayout = {
  name: 'Achievement_Criteria',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Achievement_Criteria.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 31,
  recordSize: 124,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'referredAchievement', type: 'uint32' },
    { name: 'Type', type: 'uint32' },
    { name: 'Asset', type: 'uint32' },
    { name: 'Quantity', type: 'uint32' },
    { name: 'Unk1', type: 'uint32' },
    { name: 'Unk2', type: 'uint32' },
    { name: 'Unk3', type: 'uint32' },
    { name: 'Unk4', type: 'uint32' },
    ...locstringFields('Description_lang'),
    { name: 'flags', type: 'uint32' },
    { name: 'Unk5', type: 'uint32' },
    { name: 'failAsset', type: 'uint32' },
    { name: 'failCount', type: 'uint32' },
    { name: 'uiOrder', type: 'uint32' },
  ],
};

export const ACHIEVEMENT_CRITERIA_FIELDS = {
  ID: 0,
  REFERRED_ACHIEVEMENT: 1,
  TYPE: 2,
  ASSET: 3,
  QUANTITY: 4,
  /** locale index 4 = zhCN */
  DESCRIPTION_ZH_CN: 13,
  FLAGS: 26,
  UI_ORDER: 30,
} as const;

/**
 * CharTitles.dbc（3.3.5.12340）：称号的男 / 女名（`%s` 为玩家名占位）。
 * conditionId 指向 Achievement_Reward.dbc（本服无该文件，不解析），maskId 为称号位序；二者只原值存入 source_json。
 * 来源：WoWDBDefs definitions/CharTitles.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const CHAR_TITLES_LAYOUT: DbcLayout = {
  name: 'CharTitles',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/CharTitles.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 37,
  recordSize: 148,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'conditionId', type: 'uint32' },
    ...locstringFields('MaleName_lang'),
    ...locstringFields('FemaleName_lang'),
    { name: 'maskId', type: 'uint32' },
  ],
};

export const CHAR_TITLES_FIELDS = {
  ID: 0,
  CONDITION_ID: 1,
  /** locale index 4 = zhCN */
  MALE_NAME_ZH_CN: 6,
  FEMALE_NAME_ZH_CN: 23,
  MASK_ID: 36,
} as const;

/** CurrencyCategory.dbc（3.3.5.12340）：货币分类，CurrencyTypes.CategoryID 引用其 ID */
export const CURRENCY_CATEGORY_LAYOUT: DbcLayout = {
  name: 'CurrencyCategory',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/CurrencyCategory.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 19,
  recordSize: 76,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'Unk1', type: 'uint32' },
    ...locstringFields('Name_lang'),
  ],
};

export const CURRENCY_CATEGORY_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 6,
} as const;

/** CurrencyTypes.dbc（3.3.5.12340）：货币 = ItemID 对应的物品，名称 / 图标取自线上物品；BitIndex 为货币栏位序 */
export const CURRENCY_TYPES_LAYOUT: DbcLayout = {
  name: 'CurrencyTypes',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/CurrencyTypes.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 4,
  recordSize: 16,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'ItemID', type: 'uint32' },
    { name: 'CategoryID', type: 'uint32' },
    { name: 'BitIndex', type: 'uint32' },
  ],
};

export const CURRENCY_TYPES_FIELDS = {
  ID: 0,
  ITEM_ID: 1,
  CATEGORY_ID: 2,
} as const;

/**
 * Holidays.dbc（3.3.5.12340）：节日日期与贴图；game_event.holiday 引用其 ID。
 * HolidayNameID / HolidayDescriptionID 分别指向 HolidayNames / HolidayDescriptions 的 ID。
 * 来源：WoWDBDefs definitions/Holidays.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const HOLIDAYS_LAYOUT: DbcLayout = {
  name: 'Holidays',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Holidays.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 55,
  recordSize: 220,
  fields: [
    { name: 'ID', type: 'uint32' },
    ...Array.from({ length: 10 }, (_, i) => ({
      name: `Duration_${i + 1}`,
      type: 'uint32' as const,
    })),
    ...Array.from({ length: 26 }, (_, i) => ({ name: `Date_${i + 1}`, type: 'uint32' as const })),
    ...Array.from({ length: 3 }, (_, i) => ({
      name: `TextureFilename_${i + 1}`,
      type: 'string' as const,
    })),
    ...Array.from({ length: 9 }, (_, i) => ({ name: `Unk_${i + 1}`, type: 'uint32' as const })),
    { name: 'HolidayNameID', type: 'uint32' },
    { name: 'HolidayDescriptionID', type: 'uint32' },
    { name: 'TextureFilename', type: 'string' },
    ...Array.from({ length: 3 }, (_, i) => ({ name: `UnkTail_${i + 1}`, type: 'uint32' as const })),
  ],
};

export const HOLIDAYS_FIELDS = {
  ID: 0,
  TEXTURE_FILENAME_1: 37,
  HOLIDAY_NAME_ID: 49,
  HOLIDAY_DESCRIPTION_ID: 50,
  TEXTURE_FILENAME: 51,
} as const;

/** HolidayNames.dbc（3.3.5.12340）：节日名，Holidays.HolidayNameID 引用其 ID */
export const HOLIDAY_NAMES_LAYOUT: DbcLayout = {
  name: 'HolidayNames',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/HolidayNames.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 18,
  recordSize: 72,
  fields: [{ name: 'ID', type: 'uint32' }, ...locstringFields('Name_lang')],
};

export const HOLIDAY_NAMES_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  NAME_ZH_CN: 5,
} as const;

/** HolidayDescriptions.dbc（3.3.5.12340）：节日描述，Holidays.HolidayDescriptionID 引用其 ID */
export const HOLIDAY_DESCRIPTIONS_LAYOUT: DbcLayout = {
  name: 'HolidayDescriptions',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/HolidayDescriptions.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 18,
  recordSize: 72,
  fields: [{ name: 'ID', type: 'uint32' }, ...locstringFields('Description_lang')],
};

export const HOLIDAY_DESCRIPTIONS_FIELDS = {
  ID: 0,
  /** locale index 4 = zhCN */
  DESCRIPTION_ZH_CN: 5,
} as const;

/**
 * Item.dbc（3.3.5.12340）：物品静态元数据；与服务端 item_template 通过 ID 对应。
 * 来源：WoWDBDefs definitions/Item.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const ITEM_LAYOUT: DbcLayout = {
  name: 'Item',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/Item.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 8,
  recordSize: 32,
  fields: [
    { name: 'ID', type: 'uint32' },
    { name: 'ClassID', type: 'uint32' },
    { name: 'SubclassID', type: 'uint32' },
    { name: 'Sound_override_subclassID', type: 'int32' },
    { name: 'Material', type: 'int32' },
    { name: 'DisplayInfoID', type: 'uint32' },
    { name: 'InventoryType', type: 'uint32' },
    { name: 'SheatheType', type: 'uint32' },
  ],
};

export const ITEM_FIELDS = {
  ID: 0,
  CLASS_ID: 1,
  SUBCLASS_ID: 2,
  SOUND_OVERRIDE_SUBCLASS_ID: 3,
  MATERIAL: 4,
  DISPLAY_INFO_ID: 5,
  INVENTORY_TYPE: 6,
  SHEATHE_TYPE: 7,
} as const;

/**
 * ItemSubClass.dbc（3.3.5.12340）：物品职业 / 子类。
 * 来源：WoWDBDefs definitions/ItemSubClass.dbd（BUILD 3.0.1.8303-3.3.5.12340），许可 CC BY-SA 4.0。
 */
export const ITEM_SUBCLASS_LAYOUT: DbcLayout = {
  name: 'ItemSubClass',
  build: '3.3.5.12340',
  source: 'WoWDBDefs definitions/ItemSubClass.dbd (BUILD 3.0.1.8303-3.3.5.12340)',
  license: 'CC BY-SA 4.0',
  fieldCount: 44,
  recordSize: 176,
  fields: [
    { name: 'ClassID', type: 'uint32' },
    { name: 'SubClassID', type: 'uint32' },
    { name: 'Prereq', type: 'uint32' },
    { name: 'Postreq', type: 'uint32' },
    { name: 'Flags', type: 'uint32' },
    { name: 'DisplayFlags', type: 'uint32' },
    { name: 'WeaponParrySeq', type: 'uint32' },
    { name: 'WeaponReadySeq', type: 'uint32' },
    { name: 'WeaponAttackSeq', type: 'uint32' },
    { name: 'WeaponSwingSize', type: 'uint32' },
    ...locstringFields('DisplayName_lang'),
    ...locstringFields('VerboseName_lang'),
  ],
};

export const ITEM_SUBCLASS_FIELDS = {
  CLASS_ID: 0,
  SUB_CLASS_ID: 1,
  WEAPON_SWING_SIZE: 9,
} as const;

/**
 * 同步器实际读取的全部 DBC 布局注册表（`dbc list / check / extract` 的口径；客户端共 245 个 DBC，其余不在本表）。
 * 新增 `*_LAYOUT` 必须登记，layouts.test.ts 按源文件导出扫描防漏。
 */
export const DBC_LAYOUTS: readonly DbcLayout[] = [
  ITEM_DISPLAY_INFO_LAYOUT,
  CREATURE_DISPLAY_INFO_LAYOUT,
  CREATURE_MODEL_DATA_LAYOUT,
  CREATURE_FAMILY_LAYOUT,
  CREATURE_TYPE_LAYOUT,
  AREA_TABLE_LAYOUT,
  MAP_LAYOUT,
  WORLD_MAP_AREA_LAYOUT,
  DUNGEON_MAP_LAYOUT,
  FACTION_TEMPLATE_LAYOUT,
  FACTION_LAYOUT,
  LOCK_LAYOUT,
  LOCK_TYPE_LAYOUT,
  ITEM_EXTENDED_COST_LAYOUT,
  QUEST_XP_LAYOUT,
  QUEST_FACTION_REWARD_LAYOUT,
  QUEST_SORT_LAYOUT,
  QUEST_INFO_LAYOUT,
  SPELL_LAYOUT,
  SPELL_ICON_LAYOUT,
  SPELL_CAST_TIMES_LAYOUT,
  SPELL_DURATION_LAYOUT,
  SPELL_RADIUS_LAYOUT,
  SPELL_RANGE_LAYOUT,
  SPELL_MECHANIC_LAYOUT,
  SPELL_DISPEL_TYPE_LAYOUT,
  SPELL_DIFFICULTY_LAYOUT,
  SPELL_DESCRIPTION_VARIABLES_LAYOUT,
  SKILL_LINE_LAYOUT,
  SKILL_LINE_ABILITY_LAYOUT,
  GLYPH_PROPERTIES_LAYOUT,
  TALENT_LAYOUT,
  TALENT_TAB_LAYOUT,
  GLYPH_SLOT_LAYOUT,
  SKILL_LINE_CATEGORY_LAYOUT,
  ITEM_SET_LAYOUT,
  SPELL_ITEM_ENCHANTMENT_LAYOUT,
  ACHIEVEMENT_LAYOUT,
  ACHIEVEMENT_CATEGORY_LAYOUT,
  ACHIEVEMENT_CRITERIA_LAYOUT,
  CHAR_TITLES_LAYOUT,
  CURRENCY_CATEGORY_LAYOUT,
  CURRENCY_TYPES_LAYOUT,
  HOLIDAYS_LAYOUT,
  HOLIDAY_NAMES_LAYOUT,
  HOLIDAY_DESCRIPTIONS_LAYOUT,
  ITEM_LAYOUT,
  ITEM_SUBCLASS_LAYOUT,
];
