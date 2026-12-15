import type { SysSyncRunsTable } from '@acore-wowdb/db';

import { getDb } from '../db/kysely.js';
import { parseJsonColumn } from './item.repo.js';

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
    .orderBy('finished_at', 'desc')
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
