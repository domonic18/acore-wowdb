import { describe, expect, it } from 'vitest';

import { getFieldIndex, ITEM_DISPLAY_INFO_FIELDS, ITEM_DISPLAY_INFO_LAYOUT } from './layouts.js';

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
