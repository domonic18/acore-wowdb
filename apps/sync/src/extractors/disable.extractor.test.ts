import { describe, expect, it } from 'vitest';

import { extractDisables } from './disable.extractor.js';
import type { WorldDbClient } from './world-db.js';

function missingTableError(table: string): Error & { code: string } {
  return Object.assign(new Error(`Table 'acore_world.${table}' doesn't exist`), {
    code: 'ER_NO_SUCH_TABLE',
  });
}

interface FakeTables {
  disables?: readonly object[];
  mod_mko_map_lock?: readonly object[];
}

function makeWorldDb(tables: FakeTables | 'missing'): WorldDbClient {
  return {
    async query<T extends object>(sql: string): Promise<T[]> {
      if (sql.includes('FROM disables')) {
        if (tables === 'missing') throw missingTableError('disables');
        return [...(tables.disables ?? [])] as T[];
      }
      if (sql.includes('FROM mod_mko_map_lock')) {
        if (tables === 'missing' || !tables.mod_mko_map_lock)
          throw missingTableError('mod_mko_map_lock');
        return [...tables.mod_mko_map_lock] as T[];
      }
      throw new Error(`unexpected sql: ${sql}`);
    },
    async close() {},
  };
}

describe('extractDisables', () => {
  it('当 disables 与封禁模块表都存在时应按类型分拣并数值化', async () => {
    const result = await extractDisables(
      makeWorldDb({
        disables: [
          { sourceType: 1, entry: 1, flags: 0, comment: null },
          { sourceType: 2, entry: 631, flags: 15, comment: ' Icecrown Citadel ' },
          { sourceType: 2, entry: 631, flags: 3, comment: '重复行取首行' },
          { sourceType: 0, entry: 128, flags: 0, comment: '法术不涉及' },
          { sourceType: 4, entry: 382, flags: 0, comment: '成就不涉及' },
        ],
        mod_mko_map_lock: [
          { mapId: null, zoneID: 65, comment: '龙骨荒野' },
          { mapId: 574, zoneID: 206, comment: '(5人副本)乌特加德城堡' },
          { mapId: 574, zoneID: null, comment: null },
        ],
      }),
    );
    expect([...result.disabledQuestIds]).toEqual([1]);
    expect(result.disabledMaps.size).toBe(1);
    expect(result.disabledMaps.get(631)).toEqual({
      mapId: 631,
      flags: 15,
      comment: 'Icecrown Citadel',
    });
    expect(result.keepOutZones).toEqual([
      { mapId: null, zoneId: 65, comment: '龙骨荒野' },
      { mapId: 574, zoneId: 206, comment: '(5人副本)乌特加德城堡' },
      { mapId: 574, zoneId: null, comment: '' },
    ]);
    expect(result.missingTables).toEqual([]);
  });

  it('当封禁模块表不存在时应只记 missingTables 且任务禁用照常', async () => {
    const result = await extractDisables(
      makeWorldDb({ disables: [{ sourceType: 1, entry: 5, flags: 0, comment: null }] }),
    );
    expect([...result.disabledQuestIds]).toEqual([5]);
    expect(result.keepOutZones).toEqual([]);
    expect(result.missingTables).toEqual(['mod_mko_map_lock']);
  });

  it('当两张表都不存在时应返回空集且不抛错', async () => {
    const result = await extractDisables(makeWorldDb('missing'));
    expect(result.disabledQuestIds.size).toBe(0);
    expect(result.disabledMaps.size).toBe(0);
    expect(result.missingTables).toEqual(['disables', 'mod_mko_map_lock']);
  });
});
