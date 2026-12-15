import type { SearchIndexTable } from '@acore-wowdb/db';
import { describe, expect, it } from 'vitest';

import { readSearchIndexCarryOver } from './search-carry-over.js';
import type { WowDbClient } from './target-db.js';

interface StubCall {
  readonly sql: string;
  readonly params: readonly unknown[];
}

function makeRow(entityType: string, entityId: number): SearchIndexTable {
  return {
    entity_type: entityType as SearchIndexTable['entity_type'],
    entity_id: entityId,
    name_zh: `${entityType}-${entityId}`,
    name_en: '',
    sub_text_zh: '',
    icon: '',
    quality: -1,
    item_level: 0,
    req_level: 0,
    cu_flags: 0,
    popularity: 1,
  };
}

function makeDb(rows: readonly SearchIndexTable[]): { db: WowDbClient; calls: StubCall[] } {
  const calls: StubCall[] = [];
  const db = {
    query: async (sql: string, params: readonly unknown[] = []) => {
      calls.push({ sql, params });
      return rows.filter((row) => !params.includes(row.entity_type));
    },
    execute: async () => {
      throw new Error('carry-over 只读，不应执行写操作');
    },
    insertMany: async () => 0,
    close: async () => undefined,
  } as unknown as WowDbClient;
  return { db, calls };
}

describe('readSearchIndexCarryOver', () => {
  it('当本次重建 npc 时应读出其余 entity_type 的行并按类型计数', async () => {
    const { db, calls } = makeDb([
      makeRow('item', 1),
      makeRow('item', 2),
      makeRow('quest', 3),
      makeRow('npc', 4),
    ]);

    const carryOver = await readSearchIndexCarryOver(db, ['npc']);

    expect(carryOver.rows.map((row) => row.entity_id)).toEqual([1, 2, 3]);
    expect(carryOver.countsByType.get('item')).toBe(2);
    expect(carryOver.countsByType.get('quest')).toBe(1);
    expect(carryOver.countsByType.has('npc')).toBe(false);
    expect(calls[0]?.params).toEqual(['npc']);
    expect(calls[0]?.sql).toContain('NOT IN');
  });

  it('当线上检索表只有本次重建的类型时应返回空 carry-over', async () => {
    const { db } = makeDb([makeRow('item', 1)]);
    const carryOver = await readSearchIndexCarryOver(db, ['item']);
    expect(carryOver.rows).toEqual([]);
    expect(carryOver.countsByType.size).toBe(0);
  });
});
