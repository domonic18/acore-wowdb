import { SOURCE_MASK } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { buildVendorRecords } from './vendor.builder.js';

function vendor(overrides: Partial<Parameters<typeof buildVendorRecords>[0][number]> = {}) {
  return {
    creatureId: 5108,
    slot: 0,
    itemId: 2770,
    maxCount: 0,
    incrTimeSec: 0,
    extendedCostId: 0,
    buyPrice: 1200,
    ...overrides,
  };
}

const liveItems = new Map([
  [2770, { id: 2770, nameZh: '铜矿石', nameEn: 'Copper Ore', itemLevel: 5, sourceMask: 0 }],
  [15196, { id: 15196, nameZh: '荣誉药剂', nameEn: 'Honor Potion', itemLevel: 70, sourceMask: 0 }],
]);
const liveCreatures = new Map([
  [5108, { id: 5108, nameZh: '雷娜·弗林特哈默', nameEn: 'Raena Flinthammer', maxLevel: 35 }],
  [5049, { id: 5049, nameZh: '魔导师兰布莉丝', nameEn: 'Magistrix Lambriesse', maxLevel: 70 }],
]);

function makeContext(overrides = {}) {
  return {
    liveCreatures,
    liveItems,
    extendedCostIds: new Set([1007]),
    ...overrides,
  };
}

describe('buildVendorRecords', () => {
  it('当商人与物品均在线上时应写货架行与 vendor 来源且 drop_chance 为 null', () => {
    const { vendorRecords, itemSourceRows, sourceMaskByItemId, skipped } = buildVendorRecords(
      [vendor()],
      makeContext(),
    );
    expect(vendorRecords).toEqual([
      {
        creature_id: 5108,
        item_id: 2770,
        extended_cost_id: 0,
        max_count: 0,
        incr_time_sec: 0,
        buy_price: 1200,
      },
    ]);
    expect(itemSourceRows).toEqual([
      {
        item_id: 2770,
        source_type: 'vendor',
        ref_type: 'creature',
        ref_id: 5108,
        difficulty_tag: '',
        zone_id: null,
        drop_chance: null,
        extra_json: { refNameZh: '雷娜·弗林特哈默', refNameEn: 'Raena Flinthammer', refLevel: 35 },
      },
    ]);
    expect(sourceMaskByItemId.get(2770)).toBe(SOURCE_MASK.VENDOR);
    expect(skipped).toEqual({ missingItem: 0, missingCreature: 0, missingCost: 0, duplicate: 0 });
  });

  it('当同一商人以不同代价出售同一物品时应保留两条货架行但只写一条来源', () => {
    const { vendorRecords, itemSourceRows } = buildVendorRecords(
      [vendor({ extendedCostId: 1007, buyPrice: 0 }), vendor({ slot: 1, extendedCostId: 1008 })],
      makeContext({ extendedCostIds: new Set([1007, 1008]) }),
    );
    expect(vendorRecords).toHaveLength(2);
    expect(itemSourceRows).toHaveLength(1);
  });

  it('当引用的代价不在 ItemExtendedCost.dbc 时应丢弃该货架行', () => {
    const { vendorRecords, skipped } = buildVendorRecords(
      [vendor({ itemId: 15196, extendedCostId: 999999 })],
      makeContext(),
    );
    expect(vendorRecords).toHaveLength(0);
    expect(skipped.missingCost).toBe(1);
  });

  it.each([
    ['物品 ID 为负（引用模板）', { itemId: -34040 }, 'missingItem'],
    ['物品不在线上物品表', { itemId: 33977 }, 'missingItem'],
    ['商人不在线上生物表', { creatureId: 999999 }, 'missingCreature'],
  ] as const)('当 %s 时应跳过并计数', (_case, overrides, key) => {
    const { vendorRecords, itemSourceRows, skipped } = buildVendorRecords(
      [vendor(overrides)],
      makeContext(),
    );
    expect(vendorRecords).toHaveLength(0);
    expect(itemSourceRows).toHaveLength(0);
    expect(skipped[key]).toBe(1);
  });

  it('当同一 (creature, item, extended_cost) 重复时应只保留首行', () => {
    const { vendorRecords, skipped } = buildVendorRecords(
      [vendor({ slot: 0, buyPrice: 100 }), vendor({ slot: 1, buyPrice: 200 })],
      makeContext(),
    );
    expect(vendorRecords).toHaveLength(1);
    expect(vendorRecords[0]?.buy_price).toBe(100);
    expect(skipped.duplicate).toBe(1);
  });

  it('当同一物品由多个商人出售时应按位或叠加 vendor 掩码', () => {
    const { sourceMaskByItemId } = buildVendorRecords(
      [vendor(), vendor({ creatureId: 5049 })],
      makeContext(),
    );
    expect(sourceMaskByItemId.get(2770)).toBe(SOURCE_MASK.VENDOR);
  });
});
