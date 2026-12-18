import { describe, expect, it } from 'vitest';

import { toLootDrop, toLootTableDrop } from './loot.repo.js';

describe('toLootDrop', () => {
  it('当掉落行来自 loot_index join 物品表时应拍平为 NpcDrop 并还原布尔位', () => {
    const drop = toLootDrop({
      item_id: 51999,
      name_zh: '辛达苟斯之怒',
      icon: 'inv_sword_129',
      quality: 4,
      item_level: 277,
      drop_chance: 12.5,
      min_count: 1,
      max_count: 2,
      loot_mode: 1,
      is_quest_required: true,
      reference_chain: '36497',
      condition_desc: null,
    });

    expect(drop).toEqual({
      itemId: 51999,
      nameZh: '辛达苟斯之怒',
      icon: 'inv_sword_129',
      quality: 4,
      itemLevel: 277,
      dropChance: 12.5,
      minCount: 1,
      maxCount: 2,
      lootMode: 1,
      isQuestRequired: true,
      referenceChain: '36497',
      conditionDesc: null,
    });
  });
});

describe('toLootTableDrop', () => {
  it('当掉落表行带难度标签时应拍平为掉落 DTO 并透传 difficultyTag', () => {
    const row = toLootTableDrop({
      item_id: 50730,
      name_zh: '影之哀伤',
      icon: 'inv_axe_113',
      quality: 5,
      item_level: 284,
      drop_chance: 10,
      min_count: 1,
      max_count: 1,
      loot_mode: 1,
      is_quest_required: false,
      reference_chain: null,
      condition_desc: null,
      difficulty_tag: '25H',
    });

    expect(row).toEqual({
      itemId: 50730,
      nameZh: '影之哀伤',
      icon: 'inv_axe_113',
      quality: 5,
      itemLevel: 284,
      dropChance: 10,
      minCount: 1,
      maxCount: 1,
      lootMode: 1,
      isQuestRequired: false,
      referenceChain: null,
      conditionDesc: null,
      difficultyTag: '25H',
    });
  });
});
