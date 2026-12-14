import type { ItemDetail, TooltipBatchSummary, TooltipEntityType } from '@acore-wowdb/shared';

import { getDb } from '../db/kysely.js';
import { findItemById } from './item.repo.js';

export interface ParsedTooltipKey {
  readonly entityType: TooltipEntityType;
  readonly id: number;
}

export async function findItemForTooltip(id: number): Promise<ItemDetail | null> {
  return findItemById(id);
}

/** 批量摘要查询：本轮仅同步 wowdb_items，其余实体类型先跳过待后续里程碑接入 */
export async function findTooltipBatchSummaries(
  keys: readonly ParsedTooltipKey[],
): Promise<TooltipBatchSummary[]> {
  const itemIds = [...new Set(keys.filter((k) => k.entityType === 'item').map((k) => k.id))];
  if (itemIds.length === 0) return [];

  const rows = await getDb()
    .selectFrom('wowdb_items')
    .select(['id', 'name_zh', 'quality', 'icon'])
    .where('id', 'in', itemIds)
    .execute();

  const byId = new Map(rows.map((row) => [row.id, row]));
  const result: TooltipBatchSummary[] = [];
  for (const key of keys) {
    if (key.entityType !== 'item') continue;
    const row = byId.get(key.id);
    if (!row) continue;
    result.push({
      key: `item:${row.id}`,
      nameZh: row.name_zh,
      quality: row.quality,
      icon: row.icon,
    });
  }
  return result;
}
