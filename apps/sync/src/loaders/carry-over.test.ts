import { describe, expect, it } from 'vitest';

import {
  carryOverCounts,
  filterCarryOver,
  insertCarryOver,
  readCarryOver,
  type CarryOverRow,
} from './carry-over.js';
import type { WowDbClient } from './target-db.js';

interface StubCall {
  readonly sql: string;
  readonly params: readonly unknown[];
}

function makeRow(table: string, overrides: Partial<CarryOverRow>): CarryOverRow {
  if (table === 'wowdb_item_sources') {
    return { item_id: 1, source_type: 'drop', ref_type: 'creature', ref_id: 1, ...overrides };
  }
  return { entity_type: 'item', entity_id: 1, ...overrides };
}

/** 按表名维护线上行的最小桩：仅实现 carry-over 用到的 SELECT / INSERT，排除条件按首列（归属列）模拟 */
function makeDb(live: Readonly<Record<string, readonly CarryOverRow[]>>): {
  db: WowDbClient;
  calls: StubCall[];
} {
  const calls: StubCall[] = [];
  const db = {
    query: async <T extends object>(sql: string, params: readonly unknown[] = []) => {
      calls.push({ sql, params });
      const table = /FROM "(wowdb_\w+)"/.exec(sql)?.[1] ?? '';
      const rows = (live[table] ?? []).filter((row) => !params.includes(Object.values(row)[0]));
      return rows as T[];
    },
    execute: async () => {
      throw new Error('carry-over 只读，不应执行写操作');
    },
    insertMany: async (table: string, columns: readonly string[], rows: readonly object[]) => {
      calls.push({ sql: `INSERT ${table} (${columns.join(',')})`, params: [rows.length] });
      return rows.length;
    },
    close: async () => undefined,
  } as unknown as WowDbClient;
  return { db, calls };
}

describe('readCarryOver', () => {
  it('当本次重建 npc 时应读出其余 entity_type 的行并按归属计数', async () => {
    const rows = [
      makeRow('wowdb_search_index', { entity_type: 'item', entity_id: 1 }),
      makeRow('wowdb_search_index', { entity_type: 'item', entity_id: 2 }),
      makeRow('wowdb_search_index', { entity_type: 'quest', entity_id: 3 }),
      makeRow('wowdb_search_index', { entity_type: 'npc', entity_id: 4 }),
    ];
    const { db, calls } = makeDb({ wowdb_search_index: rows });

    const bundle = await readCarryOver(db, { wowdb_search_index: [['npc']] });

    const result = bundle.wowdb_search_index!;
    expect(result.rows.map((row) => row.entity_id)).toEqual([1, 2, 3]);
    expect(result.countsByOwner.get('item')).toBe(2);
    expect(result.countsByOwner.get('quest')).toBe(1);
    expect(result.countsByOwner.has('npc')).toBe(false);
    expect(bundle.wowdb_spawns).toBeUndefined();
    expect(calls[0]?.params).toEqual(['npc']);
    expect(calls[0]?.sql).toContain('FROM "wowdb_search_index" WHERE NOT ((entity_type = $1))');
  });

  it('当同一表有多个重建归属时应以 OR 组合排除条件', async () => {
    const { db, calls } = makeDb({ wowdb_loot_index: [] });
    await readCarryOver(db, { wowdb_loot_index: [['creature'], ['disenchant']] });
    expect(calls[0]?.params).toEqual(['creature', 'disenchant']);
    expect(calls[0]?.sql).toContain('NOT ((loot_type = $1) OR (loot_type = $2))');
  });

  it('当归属为两列时应按 (source_type AND ref_type) 排除', async () => {
    const { db, calls } = makeDb({ wowdb_item_sources: [] });
    await readCarryOver(db, { wowdb_item_sources: [['drop', 'creature']] });
    expect(calls[0]?.params).toEqual(['drop', 'creature']);
    expect(calls[0]?.sql).toContain('NOT ((source_type = $1 AND ref_type = $2))');
    expect(calls[0]?.sql).toContain('extra_json');
  });

  it('当线上表只有本次重建的归属时应返回空行且不进入守卫计数', async () => {
    const { db } = makeDb({ wowdb_search_index: [makeRow('wowdb_search_index', {})] });
    const bundle = await readCarryOver(db, { wowdb_search_index: [['item']] });
    expect(bundle.wowdb_search_index?.rows).toEqual([]);
    expect(carryOverCounts(bundle).size).toBe(0);
  });
});

describe('filterCarryOver / insertCarryOver', () => {
  it('当限量只保留部分物品时应同步重算归属计数', () => {
    const result = {
      rows: [
        makeRow('wowdb_item_sources', { item_id: 1, source_type: 'vendor', ref_id: 10 }),
        makeRow('wowdb_item_sources', { item_id: 2, source_type: 'vendor', ref_id: 10 }),
        makeRow('wowdb_item_sources', {
          item_id: 1,
          source_type: 'container',
          ref_type: 'item',
          ref_id: 20,
        }),
      ],
      countsByOwner: new Map([
        ['vendor:creature', 2],
        ['container:item', 1],
      ]),
    };
    const filtered = filterCarryOver('wowdb_item_sources', result, (row) => row.item_id === 1);
    expect(filtered?.rows).toHaveLength(2);
    expect(filtered?.countsByOwner.get('vendor:creature')).toBe(1);
    expect(filtered?.countsByOwner.get('container:item')).toBe(1);
    expect(filterCarryOver('wowdb_item_sources', undefined, () => true)).toBeUndefined();
  });

  it('当写入影子表时应按各表声明列写入 __next 且跳过空表', async () => {
    const { db, calls } = makeDb({});
    await insertCarryOver(db, {
      wowdb_search_index: { rows: [], countsByOwner: new Map() },
      wowdb_spawns: {
        rows: [makeRow('wowdb_spawns', { entity_type: 'creature', entity_id: 7 })],
        countsByOwner: new Map([['creature', 1]]),
      },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.sql).toContain('INSERT wowdb_spawns__next');
    expect(calls[0]?.sql).toContain('respawn_sec');
  });
});
