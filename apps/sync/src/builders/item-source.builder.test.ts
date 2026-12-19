import { SOURCE_MASK } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import type { LootExtractionResult } from '../extractors/loot.extractor.js';
import { buildCreatureItemSources, buildDisenchantLoot } from './item-source.builder.js';

describe('buildCreatureItemSources', () => {
  it('当多生物复用同一 lootId 且同一物品存在多 lootMode 时应展开 loot_index 并合并 item_sources 唯一键', () => {
    const loot: LootExtractionResult = {
      creatureLootByLootId: new Map([
        [
          100,
          [
            {
              entry: 100,
              item: 50001,
              reference: 0,
              chance: 10,
              questRequired: false,
              lootMode: 1,
              groupId: 0,
              minCount: 1,
              maxCount: 1,
            },
            {
              entry: 100,
              item: 50001,
              reference: 0,
              chance: 25,
              questRequired: false,
              lootMode: 2,
              groupId: 0,
              minCount: 1,
              maxCount: 1,
            },
            {
              entry: 100,
              item: 99999,
              reference: 0,
              chance: 100,
              questRequired: false,
              lootMode: 1,
              groupId: 0,
              minCount: 1,
              maxCount: 1,
            },
          ],
        ],
      ]),
      referenceLootById: new Map(),
      creaturesByLootId: new Map([
        [
          100,
          [
            { entry: 36597, lootId: 100, nameZh: '巫妖王', nameEn: 'The Lich King', level: 83 },
            { entry: 39166, lootId: 100, nameZh: '巫妖王', nameEn: 'The Lich King', level: 83 },
          ],
        ],
      ]),
      disenchantLootById: new Map(),
    };

    const result = buildCreatureItemSources(loot, new Set([50001]));

    // 2 个生物 × 2 个 lootMode = 4 条 loot_index；99999 不在 validItemIds 被滤除
    expect(result.lootIndexRows).toHaveLength(4);
    expect(result.itemSourceRows).toHaveLength(2);
    expect(result.itemSourceRows[0]).toEqual({
      item_id: 50001,
      source_type: 'drop',
      ref_type: 'creature',
      ref_id: 36597,
      difficulty_tag: '',
      zone_id: null,
      drop_chance: 25,
      extra_json: { refNameZh: '巫妖王', refNameEn: 'The Lich King', refLevel: 83 },
    });
    expect(result.sourceMaskByItemId.get(50001)).toBe(SOURCE_MASK.DROP);
    expect(result.sourceMaskByItemId.has(99999)).toBe(false);
  });
});

describe('buildDisenchantLoot', () => {
  it('当分解模板含互斥组时应按均分概率展开、按 validItemIds 过滤并给材料打 DISENCHANT 位', () => {
    const loot: LootExtractionResult = {
      creatureLootByLootId: new Map(),
      referenceLootById: new Map(),
      creaturesByLootId: new Map(),
      disenchantLootById: new Map([
        [
          48,
          [
            {
              entry: 48,
              item: 34057,
              reference: 0,
              chance: 100,
              questRequired: false,
              lootMode: 1,
              groupId: 0,
              minCount: 1,
              maxCount: 3,
            },
            {
              entry: 48,
              item: 11176,
              reference: 0,
              chance: 0,
              questRequired: false,
              lootMode: 1,
              groupId: 1,
              minCount: 1,
              maxCount: 1,
            },
            {
              entry: 48,
              item: 11177,
              reference: 0,
              chance: 0,
              questRequired: false,
              lootMode: 1,
              groupId: 1,
              minCount: 1,
              maxCount: 1,
            },
          ],
        ],
        // 材料全部不在 validItemIds：不产出行
        [
          62,
          [
            {
              entry: 62,
              item: 99999,
              reference: 0,
              chance: 100,
              questRequired: false,
              lootMode: 1,
              groupId: 0,
              minCount: 1,
              maxCount: 1,
            },
          ],
        ],
      ]),
    };

    const result = buildDisenchantLoot(loot, new Set([34057, 11176]));

    expect(result.lootIndexRows).toHaveLength(2);
    expect(result.lootIndexRows[0]).toEqual({
      loot_type: 'disenchant',
      source_id: 48,
      item_id: 34057,
      drop_chance: 100,
      min_count: 1,
      max_count: 3,
      loot_mode: 1,
      difficulty_tag: '',
      is_quest_required: false,
      reference_chain: null,
      condition_desc: null,
    });
    expect(result.lootIndexRows[1]).toMatchObject({ item_id: 11176, drop_chance: 50 });
    expect(result.sourceMaskByItemId.get(34057)).toBe(SOURCE_MASK.DISENCHANT);
    expect(result.sourceMaskByItemId.get(11176)).toBe(SOURCE_MASK.DISENCHANT);
    expect(result.sourceMaskByItemId.has(11177)).toBe(false);
    expect(result.sourceMaskByItemId.has(99999)).toBe(false);
  });
});
