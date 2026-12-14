import { CU_FLAGS, SOURCE_MASK } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import type { ItemRecord } from './item.builder.js';
import { buildItemSearchIndexRecords, computeItemPopularity } from './search-index.builder.js';

function makeItem(overrides: Partial<ItemRecord> = {}): ItemRecord {
  return {
    id: 49623,
    name_zh: '影之哀伤',
    name_en: 'Shadowmourne',
    description_zh: null,
    description_en: null,
    icon: 'inv_axe_113',
    display_id: 65963,
    quality: 5,
    item_class: 2,
    item_subclass: 1,
    inventory_type: 17,
    item_level: 284,
    required_level: 80,
    bonding: 1,
    allowable_class_mask: 35,
    allowable_race_mask: 0xffffffff,
    item_set_id: null,
    source_mask: SOURCE_MASK.DROP,
    armor: 0,
    dps: 344.05,
    delay: 3700,
    stat_str: 223,
    stat_agi: 0,
    stat_sta: 198,
    stat_int: 0,
    stat_spi: 0,
    stat_sp: 0,
    stat_ap: 0,
    stat_crit: 114,
    stat_haste: 0,
    stat_hit: 0,
    stat_arp: 114,
    stat_resil: 0,
    cu_flags: 0,
    detail_json: null,
    ...overrides,
  };
}

describe('buildItemSearchIndexRecords', () => {
  it('当构建物品搜索索引时应填充中文副标题与实用度分', () => {
    const [row] = buildItemSearchIndexRecords([makeItem()]);
    expect(row).toEqual({
      entity_type: 'item',
      entity_id: 49623,
      name_zh: '影之哀伤',
      name_en: 'Shadowmourne',
      sub_text_zh: '双手斧',
      icon: 'inv_axe_113',
      quality: 5,
      item_level: 284,
      req_level: 80,
      cu_flags: 0,
      popularity: 1034,
    });
  });

  it('当物品标记隐藏或不可获取时应正确降权', () => {
    const normal = computeItemPopularity(makeItem());
    const unavailable = computeItemPopularity(
      makeItem({ source_mask: 0, cu_flags: CU_FLAGS.UNAVAILABLE }),
    );
    const hidden = computeItemPopularity(makeItem({ cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW }));

    expect(normal).toBeGreaterThan(unavailable);
    expect(unavailable).toBeGreaterThan(0);
    expect(hidden).toBe(0);
  });
});
