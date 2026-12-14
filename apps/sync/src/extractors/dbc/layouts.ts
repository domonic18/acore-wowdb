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
