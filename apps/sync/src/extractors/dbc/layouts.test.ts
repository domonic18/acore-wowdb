import { describe, expect, it } from 'vitest';

import {
  CREATURE_DISPLAY_INFO_FIELDS,
  CREATURE_DISPLAY_INFO_LAYOUT,
  CREATURE_FAMILY_FIELDS,
  CREATURE_FAMILY_LAYOUT,
  CREATURE_TYPE_FIELDS,
  CREATURE_TYPE_LAYOUT,
  getFieldIndex,
  ITEM_DISPLAY_INFO_FIELDS,
  ITEM_DISPLAY_INFO_LAYOUT,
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
