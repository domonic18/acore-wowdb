import { describe, expect, it } from 'vitest';

import { toLootDrop } from './loot.repo.js';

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
