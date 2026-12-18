import { ENTITY_PATH_SEGMENTS, type EntityType, type TooltipEntityType } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { PATH_SEGMENTS } from './scanner.js';

/** tooltip 接口类型 → shared EntityType（itemset 是接口类型名，EntityType 里是 item_set） */
const TOOLTIP_SHARED_TYPE: Record<TooltipEntityType, EntityType> = {
  item: 'item',
  spell: 'spell',
  quest: 'quest',
  achievement: 'achievement',
  itemset: 'item_set',
  npc: 'npc',
  object: 'object',
};

describe('路径段本地副本', () => {
  it('与 @acore-wowdb/shared 的 ENTITY_PATH_SEGMENTS 对齐（含 itemset 接口类型别名）', () => {
    const expected: Record<string, TooltipEntityType> = {};
    for (const [tooltipType, sharedType] of Object.entries(TOOLTIP_SHARED_TYPE) as [
      TooltipEntityType,
      EntityType,
    ][]) {
      expected[ENTITY_PATH_SEGMENTS[sharedType]] = tooltipType;
    }
    expected.itemset = 'itemset';
    expect(PATH_SEGMENTS).toEqual(expected);
  });
});
