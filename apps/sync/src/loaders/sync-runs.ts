import { createHash } from 'node:crypto';

import type { WowDbClient } from './target-db.js';

export type SyncRunStatus = 'running' | 'succeeded' | 'failed';
export type TargetEnv = 'staging' | 'production';

export interface StartSyncRunInput {
  readonly syncVersion: string;
  readonly targetEnv: TargetEnv;
  readonly sourceWorldAnchor: string;
  readonly dbcFingerprint: string;
}

export interface FinishSyncRunInput {
  readonly status: Exclude<SyncRunStatus, 'running'>;
  readonly statsJson: Readonly<Record<string, unknown>> | null;
  readonly durationMs: number;
}

/** 同一秒内输入完全相同视为同一版本；uk_sync_version 兜底防重 */
export function buildSyncVersion(
  sourceWorldAnchor: string,
  dbcFingerprint: string,
  now = new Date(),
) {
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
  const digest = createHash('sha256')
    .update(`${sourceWorldAnchor}|${dbcFingerprint}`)
    .digest('hex')
    .slice(0, 7);
  return `${stamp}-${digest}`;
}

export async function insertSyncRun(db: WowDbClient, input: StartSyncRunInput): Promise<number> {
  // DATETIME 无时区：用 UTC_TIMESTAMP 而非 NOW()，否则落库值随库端 session time_zone 漂移
  const header = await db.execute(
    `INSERT INTO wowdb_sys_sync_runs
       (sync_version, target_env, status, source_world_anchor, dbc_fingerprint, started_at)
     VALUES (?, ?, 'running', ?, ?, UTC_TIMESTAMP(3))`,
    [
      input.syncVersion,
      input.targetEnv,
      input.sourceWorldAnchor.slice(0, 255),
      input.dbcFingerprint.slice(0, 64),
    ],
  );
  return header.insertId;
}

export async function finishSyncRun(
  db: WowDbClient,
  runId: number,
  input: FinishSyncRunInput,
): Promise<void> {
  await db.execute(
    `UPDATE wowdb_sys_sync_runs
        SET status = ?, stats_json = ?, duration_ms = ?, finished_at = UTC_TIMESTAMP(3)
      WHERE id = ?`,
    [
      input.status,
      input.statsJson ? JSON.stringify(input.statsJson) : null,
      Math.round(input.durationMs),
      runId,
    ],
  );
}
