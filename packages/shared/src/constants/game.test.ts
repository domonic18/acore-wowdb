import { describe, expect, it } from 'vitest';

import {
  BONDING_NAMES_EN,
  BONDING_NAMES_ZH,
  CREATURE_RANK_COLORS,
  CREATURE_RANK_NAMES_EN,
  CREATURE_RANK_NAMES_ZH,
  DAMAGE_TYPE_NAMES_EN,
  DAMAGE_TYPE_NAMES_ZH,
  ENTITY_LIST_SEGMENTS,
  ENTITY_PATH_SEGMENTS,
  ENTITY_TYPES,
  INVENTORY_TYPE_NAMES_EN,
  INVENTORY_TYPE_NAMES_ZH,
  ITEM_CLASS_NAMES_EN,
  ITEM_CLASS_NAMES_ZH,
  ITEM_SET_TYPE_NAMES_EN,
  ITEM_SET_TYPE_NAMES_ZH,
  ITEM_SET_TYPES,
  ITEM_SUBCLASS_NAMES_EN,
  ITEM_SUBCLASS_NAMES_ZH,
  NPC_FLAG_LABELS_EN,
  NPC_FLAG_LABELS_ZH,
  QUALITY_NAMES_EN,
  QUALITY_NAMES_ZH,
  SOURCE_MASK,
  SOURCE_TYPES,
  STAT_TYPE_COLUMN,
  STAT_TYPE_NAMES_EN,
  STAT_TYPE_NAMES_ZH,
  UNIT_CLASS_NAMES_EN,
  UNIT_CLASS_NAMES_ZH,
} from './game.js';

describe('实体类型与路由段', () => {
  it('当遍历实体类型时每个都应有非空路由段', () => {
    const segments = ENTITY_TYPES.map((type) => ENTITY_PATH_SEGMENTS[type]);
    expect(segments.every((segment) => segment.length > 0)).toBe(true);
  });

  it('当查询坐骑路由段时应与法术段一致（坐骑详情由法术页承载）', () => {
    expect(ENTITY_PATH_SEGMENTS.mount).toBe(ENTITY_PATH_SEGMENTS.spell);
  });

  // 兼容重定向按列表参数名映射、流量归类按首段归类：列表段一旦撞名就会把一类页面记到另一类
  it('当遍历实体类型时列表页路由段应非空且互不重复', () => {
    const segments = ENTITY_TYPES.map((type) => ENTITY_LIST_SEGMENTS[type]);
    expect(segments.every((segment) => segment.length > 0)).toBe(true);
    expect(new Set(segments).size).toBe(ENTITY_TYPES.length);
  });

  it('当查询坐骑列表页路由段时应独立于法术列表（坐骑只有列表页）', () => {
    expect(ENTITY_LIST_SEGMENTS.mount).toBe('mounts');
    expect(ENTITY_LIST_SEGMENTS.spell).toBe('spells');
  });
});

describe('套装分类名表', () => {
  it('当遍历套装分类时每个都应有非空中英文名', () => {
    for (const type of ITEM_SET_TYPES) {
      expect(ITEM_SET_TYPE_NAMES_ZH[type]).toBeTruthy();
      expect(ITEM_SET_TYPE_NAMES_EN[type]).toBeTruthy();
    }
  });
});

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

/** 英文表漏键会让英文 UI 直接显示空标签，这里强制中英键集完全一致 */
describe('中英文静态名表键集', () => {
  const flatTables: readonly [
    string,
    Readonly<Record<number, string>>,
    Readonly<Record<number, string>>,
  ][] = [
    ['品质', QUALITY_NAMES_ZH, QUALITY_NAMES_EN],
    ['物品大类', ITEM_CLASS_NAMES_ZH, ITEM_CLASS_NAMES_EN],
    ['装备槽位', INVENTORY_TYPE_NAMES_ZH, INVENTORY_TYPE_NAMES_EN],
    ['绑定类型', BONDING_NAMES_ZH, BONDING_NAMES_EN],
    ['属性类型', STAT_TYPE_NAMES_ZH, STAT_TYPE_NAMES_EN],
    ['伤害学派', DAMAGE_TYPE_NAMES_ZH, DAMAGE_TYPE_NAMES_EN],
    ['精英类型', CREATURE_RANK_NAMES_ZH, CREATURE_RANK_NAMES_EN],
    ['单位职业', UNIT_CLASS_NAMES_ZH, UNIT_CLASS_NAMES_EN],
    ['NPC 职能', NPC_FLAG_LABELS_ZH, NPC_FLAG_LABELS_EN],
  ];

  it.each(flatTables)('当遍历「%s」表时中英文键集应一致且值非空', (_name, zh, en) => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
    for (const key of Object.keys(zh)) {
      expect(zh[Number(key)]).toBeTruthy();
      expect(en[Number(key)]).toBeTruthy();
    }
  });

  it('当遍历物品子类表时每个大类的中英文子类键集应一致且值非空', () => {
    expect(Object.keys(ITEM_SUBCLASS_NAMES_EN).sort()).toEqual(
      Object.keys(ITEM_SUBCLASS_NAMES_ZH).sort(),
    );
    for (const [itemClass, zhSubclasses] of Object.entries(ITEM_SUBCLASS_NAMES_ZH)) {
      const enSubclasses = ITEM_SUBCLASS_NAMES_EN[Number(itemClass)];
      expect(enSubclasses).toBeDefined();
      expect(Object.keys(enSubclasses ?? {}).sort()).toEqual(Object.keys(zhSubclasses).sort());
      for (const key of Object.keys(zhSubclasses)) {
        expect(zhSubclasses[Number(key)]).toBeTruthy();
        expect(enSubclasses?.[Number(key)]).toBeTruthy();
      }
    }
  });
});
