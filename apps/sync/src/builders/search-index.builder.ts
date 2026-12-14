import type { SearchIndexTable } from '@acore-wowdb/db';
import { CU_FLAGS, getItemSubTextZh } from '@acore-wowdb/shared';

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
    sub_text_zh: getItemSubTextZh(item.item_class, item.item_subclass, item.inventory_type).slice(
      0,
      255,
    ),
    icon: item.icon,
    quality: item.quality,
    item_level: item.item_level,
    req_level: item.required_level,
    cu_flags: item.cu_flags,
    popularity: computeItemPopularity(item),
  }));
}
