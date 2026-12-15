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
