import { describe, expect, it } from 'vitest';

import { CARRY_OVER_TABLES } from './carry-over.js';
import {
  ITEM_SOURCE_COLUMNS,
  LOOT_INDEX_COLUMNS,
  SEARCH_INDEX_COLUMNS,
  SPAWN_COLUMNS,
} from './columns.js';

describe('共享表插入列清单', () => {
  it('当与 carry-over 对照时四张共享表的列清单应完全一致', () => {
    expect(SEARCH_INDEX_COLUMNS).toEqual(CARRY_OVER_TABLES.wowdb_search_index.columns);
    expect(SPAWN_COLUMNS).toEqual(CARRY_OVER_TABLES.wowdb_spawns.columns);
    expect(LOOT_INDEX_COLUMNS).toEqual(CARRY_OVER_TABLES.wowdb_loot_index.columns);
    expect(ITEM_SOURCE_COLUMNS).toEqual(CARRY_OVER_TABLES.wowdb_item_sources.columns);
  });

  it('当检查自增列时四张共享表的列清单均不应包含 id', () => {
    const all = [
      ...SEARCH_INDEX_COLUMNS,
      ...SPAWN_COLUMNS,
      ...LOOT_INDEX_COLUMNS,
      ...ITEM_SOURCE_COLUMNS,
    ];
    expect(all).not.toContain('id');
  });
});
