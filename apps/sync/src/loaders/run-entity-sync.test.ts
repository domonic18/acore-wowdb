import type { Logger } from 'pino';
import { describe, expect, it } from 'vitest';

import type { CarryOverBundle } from './carry-over.js';
import { QualityGateError } from './quality-gate.js';
import { runEntitySync, type EntitySyncSpec } from './run-entity-sync.js';
import type { WowDbClient } from './target-db.js';

interface StubCall {
  readonly kind: string;
  readonly sql: string;
  readonly params: readonly unknown[];
}

function silentLog(): Logger {
  return {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
  } as unknown as Logger;
}

/** 最小桩：句柄表计数按「空表」或「1 行」返回，事务内索引 / identity 探测返回空 */
function makeStub(options: { emptyModels?: boolean } = {}): {
  db: WowDbClient;
  calls: StubCall[];
} {
  const calls: StubCall[] = [];
  const query = async <T extends object>(sql: string, params: readonly unknown[] = []) => {
    calls.push({ kind: 'query', sql, params });
    if (/GROUP BY/i.test(sql)) return [{ cnt: 0 }] as T[];
    if (/SELECT COUNT\(\*\) AS cnt/i.test(sql)) {
      return [{ cnt: options.emptyModels ? 0 : 1 }] as T[];
    }
    return [] as T[];
  };
  const execute = async (sql: string, params: readonly unknown[] = []) => {
    calls.push({ kind: 'execute', sql, params });
  };
  const tx = { query, execute };
  const db = {
    query,
    execute,
    insertMany: async () => 0,
    withTransaction: async <R>(fn: (client: typeof tx) => Promise<R>) => fn(tx),
    close: async () => undefined,
  } as unknown as WowDbClient;
  return { db, calls };
}

function baseSpec(db: WowDbClient, overrides: Partial<EntitySyncSpec> = {}): EntitySyncSpec {
  return {
    wowDb: db,
    log: silentLog(),
    scopeTables: ['wowdb_models'],
    owners: {},
    syncVersion: '20261219000000-abcdef0',
    runId: 7,
    startedAt: Date.now(),
    redisKeyPrefix: 'wowdb:dev:',
    successMessage: '模型同步成功',
    write: async () => ({
      gate: { expectedItems: null, expectedCreatures: null },
      stats: { skipped: { unreadableModels: 2 } },
      writeLog: { models: 3 },
    }),
    ...overrides,
  };
}

describe('runEntitySync', () => {
  it('当守卫通过时应重建影子表、原子切表并记录成功 sync_run', async () => {
    const { db, calls } = makeStub();
    const result = await runEntitySync(baseSpec(db));

    expect(result.runId).toBe(7);
    expect(result.syncVersion).toBe('20261219000000-abcdef0');
    expect(result.redisPublished).toBe(false);
    expect(result.stats).toMatchObject({
      models: 1,
      skipped: { unreadableModels: 2 },
      warnings: [],
      redisPublished: false,
    });
    const sqls = calls.map((call) => call.sql);
    const createIndex = sqls.findIndex((sql) => sql.includes('CREATE TABLE "wowdb_models__next"'));
    const renameIndex = sqls.findIndex((sql) => sql.includes('RENAME TO "wowdb_models"'));
    expect(createIndex).toBeGreaterThanOrEqual(0);
    expect(renameIndex).toBeGreaterThan(createIndex);
    const finish = calls.find((call) => call.sql.includes('UPDATE wowdb_sys_sync_runs'));
    expect(finish?.params[0]).toBe('succeeded');
    expect(finish?.params[3]).toBe(7);
  });

  it('当提供 transformCarryOver 时应把过滤后的结果交给 write 与守卫', async () => {
    const { db, calls } = makeStub();
    const raw: CarryOverBundle = {
      wowdb_search_index: {
        rows: [{ entity_type: 'item', entity_id: 1 }],
        countsByOwner: new Map([['item', 1]]),
      },
    };
    const filtered: CarryOverBundle = {
      wowdb_search_index: { rows: [], countsByOwner: new Map() },
    };
    let received: CarryOverBundle | undefined;
    await runEntitySync(
      baseSpec(db, {
        scopeTables: ['wowdb_search_index'],
        owners: { wowdb_search_index: [['item']] },
        transformCarryOver: () => filtered,
        write: async (carryOver) => {
          received = carryOver;
          return {
            gate: { expectedItems: null, expectedCreatures: null },
            writeLog: { searchIndex: 0 },
          };
        },
      }),
    );
    expect(received).toBe(filtered);
    expect(raw.wowdb_search_index?.rows).toHaveLength(1);
    expect(calls.some((call) => call.sql.includes('RENAME TO "wowdb_search_index"'))).toBe(true);
  });

  it('当守卫不通过时应删除影子表、标记 failed 且绝不切表', async () => {
    const { db, calls } = makeStub({ emptyModels: true });
    await expect(
      runEntitySync(baseSpec(db, { failedExtra: { limited: true } })),
    ).rejects.toBeInstanceOf(QualityGateError);

    const sqls = calls.map((call) => call.sql);
    expect(sqls.some((sql) => sql.includes('RENAME TO "wowdb_models"'))).toBe(false);
    expect(
      sqls.some(
        (sql) => sql.includes('DROP TABLE IF EXISTS "wowdb_models__next"') && sql.includes('DROP'),
      ),
    ).toBe(true);
    const finish = calls.find((call) => call.sql.includes('UPDATE wowdb_sys_sync_runs'));
    expect(finish?.params[0]).toBe('failed');
    expect(finish?.params[1]).toMatchObject({
      error: expect.stringContaining('wowdb_models 影子表为空'),
      limited: true,
    });
  });

  it('当 write 产出的 stats_json 违反跨进程契约时应拒绝写入成功行并标记 failed', async () => {
    const { db, calls } = makeStub();
    await expect(
      runEntitySync(
        baseSpec(db, {
          write: async () => ({
            gate: { expectedItems: null, expectedCreatures: null },
            stats: { items: 'many' },
          }),
        }),
      ),
    ).rejects.toThrow();

    const updates = calls.filter((call) => call.sql.includes('UPDATE wowdb_sys_sync_runs'));
    expect(updates.some((call) => call.params[0] === 'succeeded')).toBe(false);
    expect(updates.at(-1)?.params[0]).toBe('failed');
    expect(updates.at(-1)?.params[1]).toMatchObject({
      error: expect.stringContaining('items'),
    });
  });

  it('当 write 抛错时应删除影子表并标记 failed 后重抛', async () => {
    const { db, calls } = makeStub();
    const boom = new Error('构建失败');
    await expect(
      runEntitySync(
        baseSpec(db, {
          write: async () => {
            throw boom;
          },
        }),
      ),
    ).rejects.toBe(boom);

    const finish = calls.find((call) => call.sql.includes('UPDATE wowdb_sys_sync_runs'));
    expect(finish?.params[0]).toBe('failed');
    expect(finish?.params[1]).toEqual({ error: '构建失败' });
    expect(
      calls.some(
        (call) =>
          call.kind === 'execute' && call.sql.includes('DROP TABLE IF EXISTS "wowdb_models__next"'),
      ),
    ).toBe(true);
  });
});
