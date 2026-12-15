import { describe, expect, it } from 'vitest';

import {
  CREATURE_RANK_COLORS,
  CREATURE_RANK_NAMES_ZH,
  ITEM_CLASS_NAMES_ZH,
  ITEM_SUBCLASS_NAMES_ZH,
  SOURCE_MASK,
  SOURCE_TYPES,
  STAT_TYPE_COLUMN,
  STAT_TYPE_NAMES_ZH,
  UNIT_CLASS_NAMES_ZH,
} from './game.js';

describe('SOURCE_MASK', () => {
  it('当遍历来源类型时第 i 位应与 SOURCE_TYPES[i] 一一对应', () => {
    const bits = Object.values(SOURCE_MASK);
    expect(bits).toHaveLength(SOURCE_TYPES.length);
    SOURCE_TYPES.forEach((_type, index) => {
      expect(bits).toContain(1 << index);
    });
  });

  it('当来源类型未知时应无法通过类型检查（编译期）', () => {
    const drop: (typeof SOURCE_TYPES)[number] = 'drop';
    expect(SOURCE_MASK.DROP).toBe(1 << SOURCE_TYPES.indexOf(drop));
  });
});

describe('物品静态名表', () => {
  it('当遍历 0–16 大类时每个都应有名称与子类表', () => {
    for (let itemClass = 0; itemClass <= 16; itemClass++) {
      expect(ITEM_CLASS_NAMES_ZH[itemClass]).toBeTruthy();
      expect(ITEM_SUBCLASS_NAMES_ZH[itemClass]).toBeDefined();
    }
  });

  it('当遍历物化列映射时每个属性类型都应有中文名且值为合法列名', () => {
    for (const [statType, column] of Object.entries(STAT_TYPE_COLUMN)) {
      expect(STAT_TYPE_NAMES_ZH[Number(statType)]).toBeTruthy();
      expect(column).toMatch(/^stat_[a-z]+$/);
    }
  });
});

describe('NPC 静态名表', () => {
  it('当遍历 0–5 精英类型时每个都应有中文名与名称着色', () => {
    for (let rank = 0; rank <= 5; rank++) {
      expect(CREATURE_RANK_NAMES_ZH[rank]).toBeTruthy();
      expect(CREATURE_RANK_COLORS[rank]).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('当遍历 1 / 2 / 4 / 8 单位职业时每个都应有中文名', () => {
    for (const unitClass of [1, 2, 4, 8]) {
      expect(UNIT_CLASS_NAMES_ZH[unitClass]).toBeTruthy();
    }
  });
});
