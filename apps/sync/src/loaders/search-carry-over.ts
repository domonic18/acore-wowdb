import type { SearchIndexTable } from '@acore-wowdb/db';

import type { WowDbClient } from './target-db.js';

export interface SearchCarryOver {
  readonly rows: SearchIndexTable[];
  /** 切换前线上各 entity_type 的行数，供质量守卫校验 carry-over 未丢失 */
  readonly countsByType: ReadonlyMap<string, number>;
}

const SEARCH_INDEX_COLUMNS = `entity_type, entity_id, name_zh, name_en, sub_text_zh,
  icon, quality, item_level, req_level, cu_flags, popularity`;

/**
 * 读取线上检索表中「本次不重建」的 entity_type 行。
 * wowdb_search_index 由各实体管道整表重建，缺少 carry-over 时单独跑 items 会清空 npc 行（反之亦然）。
 */
export async function readSearchIndexCarryOver(
  db: WowDbClient,
  rebuiltEntityTypes: readonly string[],
): Promise<SearchCarryOver> {
  const placeholders = rebuiltEntityTypes.map(() => '?').join(', ');
  const rows = await db.query<SearchIndexTable>(
    `SELECT ${SEARCH_INDEX_COLUMNS} FROM wowdb_search_index
      WHERE entity_type NOT IN (${placeholders})`,
    [...rebuiltEntityTypes],
  );

  const countsByType = new Map<string, number>();
  for (const row of rows) {
    countsByType.set(row.entity_type, (countsByType.get(row.entity_type) ?? 0) + 1);
  }

  return { rows, countsByType };
}
