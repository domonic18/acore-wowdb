import type { SearchIndexTable } from '@acore-wowdb/db';
import { CU_FLAGS, getItemSubText } from '@acore-wowdb/shared';

import type { CreatureRecord } from './creature.builder.js';
import type { ItemRecord } from './item.builder.js';

export type SearchIndexRecord = SearchIndexTable;

/**
 * 物品搜索排序实用度分：高品质、高装等、可获取且已中文化的物品排前；占位项置 0。
 */
export function computeItemPopularity(item: ItemRecord): number {
  if ((item.cu_flags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0) {
    return 0;
  }
  const base = item.quality * 100 + Math.min(item.item_level, 400);
  const sourceBonus = item.source_mask !== 0 ? 200 : 0;
  const zhBonus = item.name_zh !== item.name_en ? 50 : 0;
  const total = base + sourceBonus + zhBonus;
  return (item.cu_flags & CU_FLAGS.UNAVAILABLE) !== 0 ? Math.floor(total / 2) : total;
}

export function buildItemSearchIndexRecords(items: readonly ItemRecord[]): SearchIndexRecord[] {
  return items.map((item) => ({
    entity_type: 'item',
    entity_id: item.id,
    name_zh: item.name_zh,
    name_en: item.name_en,
    // 列名即 sub_text_zh：检索表只物化中文副标题，英文 UI 待 enUS DBC 回填后再议
    sub_text_zh: getItemSubText(
      item.item_class,
      item.item_subclass,
      item.inventory_type,
      'zh-CN',
    ).slice(0, 255),
    icon: item.icon,
    quality: item.quality,
    item_level: item.item_level,
    req_level: item.required_level,
    cu_flags: item.cu_flags,
    popularity: computeItemPopularity(item),
  }));
}

/**
 * NPC 搜索排序实用度分：首领与有刷新点的生物排前；触发器 / 占位项置 0。
 * NPC 无品质与装等概念，quality 恒为 -1、item_level / req_level 恒为 0。
 */
export function computeNpcPopularity(creature: CreatureRecord, hasSpawn: boolean): number {
  if ((creature.cu_flags & CU_FLAGS.EXCLUDE_FOR_LISTVIEW) !== 0) {
    return 0;
  }
  return creature.max_level + (creature.is_boss === 1 ? 500 : 0) + (hasSpawn ? 100 : 0);
}

export function buildNpcSearchIndexRecords(
  creatures: readonly CreatureRecord[],
  entityIdsWithSpawn: ReadonlySet<number>,
): SearchIndexRecord[] {
  return creatures.map((creature) => ({
    entity_type: 'npc',
    entity_id: creature.id,
    name_zh: creature.name_zh,
    name_en: creature.name_en,
    sub_text_zh: creature.sub_name_zh.slice(0, 255),
    icon: creature.icon,
    quality: -1,
    item_level: 0,
    req_level: 0,
    cu_flags: creature.cu_flags,
    popularity: computeNpcPopularity(creature, entityIdsWithSpawn.has(creature.id)),
  }));
}
