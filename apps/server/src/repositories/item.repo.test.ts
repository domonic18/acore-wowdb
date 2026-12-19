import type { ItemSourcesTable, ItemsTable } from '@acore-wowdb/db';
import type { Selectable } from 'kysely';
import { describe, expect, it } from 'vitest';

import { toItemDetail, toItemSource, toItemSummary } from './item.repo.js';
import { escapeLike } from './sql-helpers.js';

function makeItemRow(overrides: Partial<Selectable<ItemsTable>> = {}): Selectable<ItemsTable> {
  return {
    id: 49623,
    name_zh: '影之哀伤',
    name_en: 'Shadowmourne',
    description_zh: '寒冰王座的诅咒',
    description_en: 'Curse of Icecrown',
    icon: 'inv_axe_113',
    display_id: 65153,
    quality: 5,
    item_class: 2,
    item_subclass: 1,
    inventory_type: 17,
    item_level: 284,
    required_level: 80,
    bonding: 1,
    allowable_class_mask: 0xffffffff,
    allowable_race_mask: 0xffffffff,
    item_set_id: null,
    source_mask: 4,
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
    detail_json: {
      sellPrice: 504762,
      maxCount: 1,
      maxDurability: 145,
      statList: [
        { type: 4, value: 223 },
        { type: 7, value: 198 },
        { type: 32, value: 114 },
        { type: 44, value: 114 },
      ],
    },
    ...overrides,
  };
}

describe('toItemSummary', () => {
  it('当数据库行齐全时应映射为 camelCase 并把 0xffffffff 掩码还原为 -1', () => {
    const summary = toItemSummary(makeItemRow());

    expect(summary.id).toBe(49623);
    expect(summary.nameZh).toBe('影之哀伤');
    expect(summary.itemLevel).toBe(284);
    expect(summary.allowableClassMask).toBe(-1);
    expect(summary.allowableRaceMask).toBe(-1);
    expect(summary.stats).toEqual({
      str: 223,
      agi: 0,
      sta: 198,
      int: 0,
      spi: 0,
      sp: 0,
      ap: 0,
      crit: 114,
      haste: 0,
      hit: 0,
      arp: 114,
      resil: 0,
    });
  });

  it('当可空描述为 null 且存在负属性与限定职业掩码时应保留精确值', () => {
    const summary = toItemSummary(
      makeItemRow({
        description_zh: null,
        allowable_class_mask: 35,
        stat_str: -15,
        dps: null,
      }),
    );

    expect(summary.descriptionZh).toBe('');
    expect(summary.allowableClassMask).toBe(35);
    expect(summary.stats.str).toBe(-15);
    expect(summary.dps).toBeNull();
  });
});

describe('toItemDetail', () => {
  it('当 detail_json 为部分对象或 null 时应由 itemDetailJsonSchema 补齐默认值', () => {
    const withPartial = toItemDetail(makeItemRow());
    expect(withPartial.detail.sellPrice).toBe(504762);
    expect(withPartial.detail.stackable).toBe(1);
    expect(withPartial.detail.sockets).toEqual([]);

    const withNull = toItemDetail(makeItemRow({ detail_json: null, description_en: null }));
    expect(withNull.descriptionEn).toBe('');
    expect(withNull.detail.buyPrice).toBe(0);
    expect(withNull.detail.weapon).toBeNull();
  });
});

describe('toItemSource', () => {
  it('当 extra_json 含来源快照时应拍平为 ItemSource', () => {
    const row: Selectable<ItemSourcesTable> = {
      id: 1,
      item_id: 50730,
      source_type: 'drop',
      ref_type: 'creature',
      ref_id: 39168,
      difficulty_tag: '',
      zone_id: null,
      drop_chance: 20.99,
      extra_json: {
        refNameZh: '巫妖王',
        refNameEn: 'The Lich King',
        refLevel: 83,
      },
    };

    expect(toItemSource(row)).toEqual({
      sourceType: 'drop',
      refType: 'creature',
      refId: 39168,
      difficultyTag: '',
      zoneId: null,
      dropChance: 20.99,
      refNameZh: '巫妖王',
      refNameEn: 'The Lich King',
      refLevel: 83,
    });
  });
});

describe('escapeLike', () => {
  it.each([
    ['普通文本不变', '影之哀伤', '影之哀伤'],
    ['转义百分号与下划线', '100%_test', '100\\%\\_test'],
    ['转义反斜杠', 'a\\b', 'a\\\\b'],
  ])('当输入为%s时应正确转义 LIKE 通配符', (_label, input, expected) => {
    expect(escapeLike(input)).toBe(expected);
  });
});
