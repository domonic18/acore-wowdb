import { CU_FLAGS, SOURCE_MASK } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import type {
  LootTemplateEntry,
  ObjectLootExtractionResult,
} from '../extractors/loot.extractor.js';
import type { ObjectTemplateRow } from '../extractors/object.extractor.js';
import type { LockEntry } from '../parsers/lock.js';
import {
  buildObjectItemSources,
  buildObjectRecords,
  type ObjectBuildContext,
} from './object.builder.js';

function makeTemplate(overrides: Partial<ObjectTemplateRow> = {}): ObjectTemplateRow {
  return {
    entry: 1731,
    type: 3,
    displayId: 100,
    name: 'Copper Vein',
    iconName: 'mine',
    castBarCaption: 'Mining',
    size: 1,
    data: [38, 1502, 0, 0, 0, 0, 0, 0, 0, 0],
    faction: 0,
    flags: 0,
    minGold: 0,
    maxGold: 0,
    ...overrides,
  };
}

const locks: ReadonlyMap<number, LockEntry> = new Map([
  [29, { id: 29, keys: [{ type: 2, index: 2, skill: 1 }] }],
  [38, { id: 38, keys: [{ type: 2, index: 3, skill: 65 }] }],
  [75, { id: 75, keys: [{ type: 1, index: 1, skill: 0 }] }],
]);
const lockTypeNameZh: ReadonlyMap<number, string> = new Map([
  [2, '草药学'],
  [3, '采矿'],
  [19, '钓鱼'],
]);

function makeContext(overrides: Partial<ObjectBuildContext> = {}): ObjectBuildContext {
  return {
    locales: new Map([[1731, { nameZh: '铜矿', castBarCaptionZh: '采矿' }]]),
    locks,
    lockTypeNameZh,
    zoneIdByEntityId: new Map([[1731, 12]]),
    entityIdsWithSpawn: new Set([1731]),
    ...overrides,
  };
}

describe('buildObjectRecords', () => {
  it('当为矿脉时应取 Lock 技能需求、掉落 ID 与来源类型 mining', () => {
    const { records, searchIndex, sourceTypeByEntry } = buildObjectRecords(
      [makeTemplate()],
      makeContext(),
    );
    expect(records[0]).toMatchObject({
      id: 1731,
      name_zh: '铜矿',
      name_en: 'Copper Vein',
      object_type: 3,
      req_skill_id: 186,
      req_skill_value: 65,
      zone_id: 12,
      cu_flags: 0,
    });
    expect(records[0]?.detail_json).toMatchObject({
      lockId: 38,
      lootId: 1502,
      reqSkillNameZh: '采矿',
      iconName: 'mine',
      castBarCaptionZh: '采矿',
      data: [38, 1502, 0, 0, 0, 0, 0, 0, 0, 0],
    });
    expect(sourceTypeByEntry.get(1731)).toBe('mining');
    expect(searchIndex[0]).toMatchObject({
      entity_type: 'object',
      entity_id: 1731,
      sub_text_zh: '箱子',
      quality: -1,
      popularity: 150,
    });
  });

  it('当为草药点时应映射到 herbalism 与 SkillLine 182', () => {
    const { records, sourceTypeByEntry } = buildObjectRecords(
      [makeTemplate({ entry: 1617, name: 'Silverleaf', data: [29, 1414, 0, 0, 0, 0, 0, 0, 0, 0] })],
      makeContext(),
    );
    expect(records[0]).toMatchObject({
      name_zh: 'Silverleaf',
      req_skill_id: 182,
      req_skill_value: 1,
    });
    expect(records[0]?.detail_json).toMatchObject({ reqSkillNameZh: '草药学' });
    expect(sourceTypeByEntry.get(1617)).toBe('herbalism');
  });

  it('当箱子只有钥匙开启方式时应无技能需求并归 drop', () => {
    const { records, sourceTypeByEntry } = buildObjectRecords(
      [makeTemplate({ name: 'Ironbound Chest', data: [75, 2048, 0, 0, 0, 0, 0, 0, 0, 0] })],
      makeContext(),
    );
    expect(records[0]).toMatchObject({ req_skill_id: 0, req_skill_value: 0 });
    expect(records[0]?.detail_json).toMatchObject({ lockId: 75, lootId: 2048, reqSkillNameZh: '' });
    expect(sourceTypeByEntry.get(1731)).toBe('drop');
  });

  it('当为钓鱼池时 Data0 不应视为锁且技能固定为钓鱼', () => {
    const { records, sourceTypeByEntry } = buildObjectRecords(
      [
        makeTemplate({
          entry: 400076,
          type: 25,
          name: 'Floating Wreck',
          data: [5, 8005, 0, 0, 0, 0, 0, 0, 0, 0],
        }),
      ],
      makeContext(),
    );
    expect(records[0]).toMatchObject({ object_type: 25, req_skill_id: 356, req_skill_value: 0 });
    expect(records[0]?.detail_json).toMatchObject({
      lockId: 0,
      lootId: 8005,
      reqSkillNameZh: '钓鱼',
    });
    expect(sourceTypeByEntry.get(400076)).toBe('fishing');
  });

  it('当为门等未列类型时应排除列表且不解析 Data 列', () => {
    const { records, searchIndex, sourceTypeByEntry } = buildObjectRecords(
      [
        makeTemplate({
          entry: 500001,
          type: 0,
          name: 'Gate',
          data: [99, 99, 0, 0, 0, 0, 0, 0, 0, 0],
        }),
      ],
      makeContext({ entityIdsWithSpawn: new Set([500001]) }),
    );
    expect(records[0]).toMatchObject({
      cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
      req_skill_id: 0,
    });
    expect(records[0]?.detail_json).toMatchObject({ lockId: 0, lootId: 0 });
    expect(sourceTypeByEntry.size).toBe(0);
    expect(searchIndex[0]?.popularity).toBe(0);
  });

  it('当无译文时应回落英文名', () => {
    const { records } = buildObjectRecords(
      [makeTemplate({ entry: 200001, name: 'Bench' })],
      makeContext({ entityIdsWithSpawn: new Set([200001]) }),
    );
    expect(records[0]).toMatchObject({ name_zh: 'Bench', name_en: 'Bench' });
  });

  it('当名称为空且无刷新点无掉落时应按占位处理并标记不可获取', () => {
    const { records, searchIndex } = buildObjectRecords(
      [makeTemplate({ entry: 200002, type: 13, name: '', data: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] })],
      makeContext({ entityIdsWithSpawn: new Set() }),
    );
    expect(records[0]).toMatchObject({
      name_zh: '物体 #200002',
      cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
    });
    expect(searchIndex[0]?.cu_flags).toBe(CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE);
  });

  it('当 addon 缺失且 Data1 为负数时应钳制无符号列并保留 data 原值', () => {
    const { records } = buildObjectRecords(
      [
        makeTemplate({
          entry: 200003,
          data: [0, -1, 0, 0, 0, 0, 0, 0, 0, 0],
          faction: -1,
          flags: -1,
          size: -2,
        }),
      ],
      makeContext({ entityIdsWithSpawn: new Set([200003]) }),
    );
    expect(records[0]?.detail_json).toMatchObject({
      faction: 0,
      flags: 0,
      size: 0,
      data: [0, -1, 0, 0, 0, 0, 0, 0, 0, 0],
    });
  });
});

function lootEntry(item: number, chance: number, extra: Partial<LootTemplateEntry> = {}) {
  return {
    entry: 1,
    item,
    reference: 0,
    chance,
    questRequired: false,
    lootMode: 1,
    groupId: 0,
    minCount: 1,
    maxCount: 1,
    ...extra,
  } satisfies LootTemplateEntry;
}

function makeLoot(): ObjectLootExtractionResult {
  return {
    referenceLootById: new Map([[11000, [lootEntry(2772, 100, { reference: 0 })]]]),
    gameobjectLootByLootId: new Map([
      [1502, [lootEntry(2770, 100), lootEntry(2770, 20, { lootMode: 2 }), lootEntry(9999, 50)]],
      [8005, [lootEntry(2773, 10)]],
    ]),
    itemLootById: new Map([
      [5040, [{ ...lootEntry(0, 100), reference: 11000 }]],
      [7777, [lootEntry(2770, 100)]],
    ]),
    fishingLootByZoneId: new Map([[12, [lootEntry(2773, 5)]]]),
  };
}

const liveItems = new Map([
  [2770, { id: 2770, nameZh: '铜矿石', nameEn: 'Copper Ore', itemLevel: 5, sourceMask: 0 }],
  [2772, { id: 2772, nameZh: '破旧的锁甲', nameEn: 'Worn Mail', itemLevel: 1, sourceMask: 0 }],
  [2773, { id: 2773, nameZh: '新鲜的大鱼', nameEn: 'Raw Fish', itemLevel: 1, sourceMask: 0 }],
  [
    5040,
    { id: 5040, nameZh: '铁质锁盒', nameEn: 'Iron Bound Lockbox', itemLevel: 20, sourceMask: 0 },
  ],
]);
const liveZones = new Map([[12, { id: 12, nameZh: '艾尔文森林', nameEn: 'Elwynn Forest' }]]);

describe('buildObjectItemSources', () => {
  const templates = [
    makeTemplate(),
    makeTemplate({
      entry: 400076,
      type: 25,
      name: 'Floating Wreck',
      data: [5, 8005, 0, 0, 0, 0, 0, 0, 0, 0],
    }),
  ];
  const { records, sourceTypeByEntry } = buildObjectRecords(templates, makeContext());

  it('当为矿脉掉落时应写 gameobject loot_index 与 mining 来源并过滤线上不存在的物品', () => {
    const { lootIndexRows, itemSourceRows, sourceMaskByItemId } = buildObjectItemSources(
      records,
      sourceTypeByEntry,
      { loot: makeLoot(), liveItems, liveZones },
    );
    const chestRows = lootIndexRows.filter((row) => row.source_id === 1731);
    expect(chestRows).toHaveLength(2);
    expect(chestRows[0]).toMatchObject({
      loot_type: 'gameobject',
      source_id: 1731,
      item_id: 2770,
      drop_chance: 100,
      min_count: 1,
      max_count: 1,
      is_quest_required: false,
      reference_chain: null,
    });
    expect(lootIndexRows.some((row) => row.item_id === 9999)).toBe(false);

    const source = itemSourceRows.find((row) => row.ref_id === 1731);
    expect(source).toMatchObject({
      item_id: 2770,
      source_type: 'mining',
      ref_type: 'gameobject',
      zone_id: 12,
      drop_chance: 100,
      extra_json: { refNameZh: '铜矿', refNameEn: 'Copper Vein', refLevel: 0 },
    });
    expect(sourceMaskByItemId.get(2770)).toBe(SOURCE_MASK.MINING);
  });

  it('当同一物品跨 loot_mode 重复时应只写一条来源并取最高掉落率', () => {
    const { itemSourceRows } = buildObjectItemSources(records, sourceTypeByEntry, {
      loot: makeLoot(),
      liveItems,
      liveZones,
    });
    const rows = itemSourceRows.filter(
      (row) => row.ref_type === 'gameobject' && row.ref_id === 1731,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.drop_chance).toBe(100);
  });

  it('当为钓鱼池时应写 fishing 来源', () => {
    const { itemSourceRows, sourceMaskByItemId } = buildObjectItemSources(
      records,
      sourceTypeByEntry,
      {
        loot: makeLoot(),
        liveItems,
        liveZones,
      },
    );
    expect(itemSourceRows.find((row) => row.ref_id === 400076)).toMatchObject({
      source_type: 'fishing',
      ref_type: 'gameobject',
      item_id: 2773,
    });
    expect(sourceMaskByItemId.get(2773)).toBe(SOURCE_MASK.FISHING);
  });

  it('当为容器物品时应展开引用模板并写 container 来源', () => {
    const { lootIndexRows, itemSourceRows, sourceMaskByItemId } = buildObjectItemSources(
      records,
      sourceTypeByEntry,
      { loot: makeLoot(), liveItems, liveZones },
    );
    expect(lootIndexRows).toContainEqual(
      expect.objectContaining({
        loot_type: 'item',
        source_id: 5040,
        item_id: 2772,
        drop_chance: 100,
        reference_chain: '11000',
      }),
    );
    expect(itemSourceRows.find((row) => row.source_type === 'container')).toMatchObject({
      item_id: 2772,
      ref_type: 'item',
      ref_id: 5040,
      zone_id: null,
      drop_chance: 100,
      extra_json: { refNameZh: '铁质锁盒', refNameEn: 'Iron Bound Lockbox', refLevel: 20 },
    });
    expect(sourceMaskByItemId.get(2772)).toBe(SOURCE_MASK.CONTAINER);
  });

  it('当容器物品不在线上物品表时应跳过', () => {
    const { lootIndexRows } = buildObjectItemSources(records, sourceTypeByEntry, {
      loot: makeLoot(),
      liveItems,
      liveZones,
    });
    expect(lootIndexRows.some((row) => row.source_id === 7777)).toBe(false);
  });

  it('当为区域钓鱼时应按区域写 fishing 来源', () => {
    const { lootIndexRows, itemSourceRows } = buildObjectItemSources(records, sourceTypeByEntry, {
      loot: makeLoot(),
      liveItems,
      liveZones,
    });
    expect(lootIndexRows).toContainEqual(
      expect.objectContaining({
        loot_type: 'fishing',
        source_id: 12,
        item_id: 2773,
        drop_chance: 5,
      }),
    );
    expect(itemSourceRows.find((row) => row.ref_type === 'zone')).toMatchObject({
      item_id: 2773,
      source_type: 'fishing',
      ref_id: 12,
      zone_id: 12,
      drop_chance: 5,
      extra_json: { refNameZh: '艾尔文森林', refNameEn: 'Elwynn Forest', refLevel: 0 },
    });
  });

  it('当区域不在线上区域表时应以占位名写入', () => {
    const loot = makeLoot();
    loot.fishingLootByZoneId.set(99999, [lootEntry(2770, 1)]);
    const { itemSourceRows } = buildObjectItemSources(records, sourceTypeByEntry, {
      loot,
      liveItems,
      liveZones,
    });
    expect(itemSourceRows.find((row) => row.ref_id === 99999)?.extra_json).toEqual({
      refNameZh: '区域 #99999',
      refNameEn: '',
      refLevel: 0,
    });
  });
});
