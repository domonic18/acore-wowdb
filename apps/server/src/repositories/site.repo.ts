import type { SysSyncRunsTable } from '@acore-wowdb/db';

import { getDb } from '../db/kysely.js';
import { parseJsonColumn } from './sql-helpers.js';

export type SyncTargetEnv = SysSyncRunsTable['target_env'];

export interface SiteSyncRunRow {
  readonly syncVersion: string;
  readonly stats: Record<string, unknown>;
  readonly finishedAt: Date;
}

export async function findRecentSucceededRuns(
  targetEnv: SyncTargetEnv,
  limit = 20,
): Promise<SiteSyncRunRow[]> {
  const rows = await getDb()
    .selectFrom('wowdb_sys_sync_runs')
    .select(['sync_version', 'stats_json', 'finished_at'])
    .where('status', '=', 'succeeded')
    .where('target_env', '=', targetEnv)
    // 自增 id 即真实时间顺序；按 finished_at 排序会在 DATETIME 时区口径切换时被旧行压住
    .orderBy('id', 'desc')
    .limit(limit)
    .execute();
  return rows.flatMap((row) =>
    row.finished_at === null
      ? []
      : [
          {
            syncVersion: row.sync_version,
            stats: parseJsonColumn(row.stats_json),
            finishedAt: row.finished_at,
          },
        ],
  );
}

export interface SyncRunDetailRow extends SiteSyncRunRow {
  readonly startedAt: Date;
  readonly durationMs: number | null;
  readonly sourceWorldAnchor: string;
  readonly dbcFingerprint: string;
}

/** MCP get_sync_status：该环境最近一条成功同步记录的完整元信息 */
export async function findLatestSucceededRun(
  targetEnv: SyncTargetEnv,
): Promise<SyncRunDetailRow | null> {
  const row = await getDb()
    .selectFrom('wowdb_sys_sync_runs')
    .select([
      'sync_version',
      'stats_json',
      'finished_at',
      'started_at',
      'duration_ms',
      'source_world_anchor',
      'dbc_fingerprint',
    ])
    .where('status', '=', 'succeeded')
    .where('target_env', '=', targetEnv)
    .orderBy('id', 'desc')
    .executeTakeFirst();
  if (!row || row.finished_at === null) return null;
  return {
    syncVersion: row.sync_version,
    stats: parseJsonColumn(row.stats_json),
    finishedAt: row.finished_at,
    startedAt: row.started_at,
    durationMs: row.duration_ms,
    sourceWorldAnchor: row.source_world_anchor,
    dbcFingerprint: row.dbc_fingerprint,
  };
}
