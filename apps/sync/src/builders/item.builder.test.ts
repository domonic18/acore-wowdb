import { CU_FLAGS, itemDetailJsonSchema, SOURCE_MASK } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { buildItemRecord, type ItemBuilderRow } from './item.builder.js';

function makeRawItem(overrides: Partial<ItemBuilderRow> = {}): ItemBuilderRow {
  return {
    entry: 49623,
    class: 2,
    subclass: 1,
    name: 'Shadowmourne',
    displayid: 65963,
    Quality: 5,
    Flags: 0,
    FlagsExtra: 0,
    BuyCount: 1,
    BuyPrice: 0,
    SellPrice: 540200,
    InventoryType: 17,
    AllowableClass: 35,
    AllowableRace: -1,
    ItemLevel: 284,
    RequiredLevel: 80,
    RequiredSkill: 0,
    RequiredSkillRank: 0,
    requiredspell: 0,
    requiredhonorrank: 0,
    RequiredReputationFaction: 0,
    RequiredReputationRank: 0,
    maxcount: 1,
    stackable: 1,
    ContainerSlots: 0,
    stat_type1: 4,
    stat_value1: 223,
    stat_type2: 7,
    stat_value2: 198,
    stat_type3: 32,
    stat_value3: 114,
    stat_type4: 44,
    stat_value4: 114,
    stat_type5: 48,
    stat_value5: 0,
    stat_type6: 0,
    stat_value6: 0,
    stat_type7: 0,
    stat_value7: 0,
    stat_type8: 0,
    stat_value8: 0,
    stat_type9: 0,
    stat_value9: 0,
    stat_type10: 0,
    stat_value10: 0,
    dmg_min1: 954,
    dmg_max1: 1592,
    dmg_type1: 0,
    dmg_min2: 0,
    dmg_max2: 0,
    dmg_type2: 0,
    armor: 0,
    holy_res: 0,
    fire_res: 0,
    nature_res: 0,
    frost_res: 0,
    shadow_res: 0,
    arcane_res: 0,
    delay: 3700,
    spellid_1: 71903,
    spelltrigger_1: 1,
    spellcharges_1: 0,
    spellppmRate_1: 0,
    spellcooldown_1: -1,
    spellcategory_1: 0,
    spellcategorycooldown_1: -1,
    spellid_2: 0,
    spelltrigger_2: 0,
    spellcharges_2: 0,
    spellppmRate_2: 0,
    spellcooldown_2: 0,
    spellcategory_2: 0,
    spellcategorycooldown_2: 0,
    spellid_3: 0,
    spelltrigger_3: 0,
    spellcharges_3: 0,
    spellppmRate_3: 0,
    spellcooldown_3: 0,
    spellcategory_3: 0,
    spellcategorycooldown_3: 0,
    spellid_4: 0,
    spelltrigger_4: 0,
    spellcharges_4: 0,
    spellppmRate_4: 0,
    spellcooldown_4: 0,
    spellcategory_4: 0,
    spellcategorycooldown_4: 0,
    spellid_5: 0,
    spelltrigger_5: 0,
    spellcharges_5: 0,
    spellppmRate_5: 0,
    spellcooldown_5: 0,
    spellcategory_5: 0,
    spellcategorycooldown_5: 0,
    bonding: 1,
    description: '',
    startquest: 0,
    lockid: 0,
    Material: 1,
    RandomProperty: 0,
    RandomSuffix: 0,
    itemset: 0,
    MaxDurability: 145,
    socketColor_1: 2,
    socketContent_1: 0,
    socketColor_2: 2,
    socketContent_2: 0,
    socketColor_3: 2,
    socketContent_3: 0,
    socketBonus: 3312,
    GemProperties: 0,
    RequiredDisenchantSkill: -1,
    duration: 0,
    ItemLimitCategory: 0,
    HolidayId: 0,
    DisenchantID: 0,
    ...overrides,
  };
}

describe('buildItemRecord', () => {
  it('当构建传说武器影之哀伤时应正确计算 DPS、属性列、detail_json 与图标', () => {
    const record = buildItemRecord(
      makeRawItem(),
      { nameZh: '影之哀伤', descriptionZh: '悲伤之刃' },
      new Map([[65963, 'inv_axe_113']]),
      SOURCE_MASK.QUEST,
    );

    expect(record.id).toBe(49623);
    expect(record.name_zh).toBe('影之哀伤');
    expect(record.name_en).toBe('Shadowmourne');
    expect(record.description_zh).toBe('悲伤之刃');
    expect(record.icon).toBe('inv_axe_113');
    // (954 + 1592) / 2 / 3.7 = 344.054... -> 344.05
    expect(record.dps).toBe(344.05);
    expect(record.stat_str).toBe(223);
    expect(record.stat_sta).toBe(198);
    expect(record.stat_crit).toBe(114);
    expect(record.stat_arp).toBe(114);
    expect(record.allowable_race_mask).toBe(0xffffffff);
    expect(record.allowable_class_mask).toBe(35);
    expect(record.item_set_id).toBeNull();
    expect(record.cu_flags).toBe(0);

    const detail = itemDetailJsonSchema.parse(record.detail_json);
    expect(detail.sockets).toHaveLength(3);
    expect(detail.spells).toHaveLength(1);
    expect(detail.spells[0]?.id).toBe(71903);
    expect(detail.statList).toHaveLength(4);
    expect(detail.weapon).toEqual({
      damages: [{ min: 954, max: 1592, type: 0 }],
      delay: 3700,
    });
    expect(detail.resistances).toBeNull();
  });

  it('当物品缺少中文本地化且无来源且含 [PH] 标记时应回退英文名并打全量可见性掩码', () => {
    const record = buildItemRecord(
      makeRawItem({
        entry: 99999,
        name: '[PH] Debug Blade',
        dmg_min1: 0,
        dmg_max1: 0,
        delay: 0,
        stat_type1: 4,
        stat_value1: -10,
        stat_type2: 37,
        stat_value2: 25,
        stat_type3: 0,
        stat_value3: 0,
        stat_type4: 0,
        stat_value4: 0,
        fire_res: 15,
      }),
      undefined,
      new Map(),
      0,
    );

    expect(record.name_zh).toBe('[PH] Debug Blade');
    expect(record.icon).toBe('');
    expect(record.dps).toBeNull();
    expect(record.stat_str).toBe(-10);
    expect(record.cu_flags).toBe(CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE);

    const detail = itemDetailJsonSchema.parse(record.detail_json);
    // 精准等级（37）未物化成列但保留在 statList
    expect(detail.statList).toEqual([
      { type: 4, value: -10 },
      { type: 37, value: 25 },
    ]);
    expect(detail.resistances?.fire).toBe(15);
  });

  it('当物品带 ITEM_FLAG_DEPRECATED 时应叠加 SERVER_DISABLED 并排除出列表，有来源也不保留', () => {
    const record = buildItemRecord(
      makeRawItem({ Flags: 0x10 | 0x8 }),
      undefined,
      new Map(),
      SOURCE_MASK.VENDOR,
    );
    expect(record.cu_flags).toBe(CU_FLAGS.SERVER_DISABLED | CU_FLAGS.EXCLUDE_FOR_LISTVIEW);
    // 不带弃用位的同来源物品保持零标记
    const normal = buildItemRecord(
      makeRawItem({ Flags: 0x8 }),
      undefined,
      new Map(),
      SOURCE_MASK.VENDOR,
    );
    expect(normal.cu_flags).toBe(0);
  });
});
