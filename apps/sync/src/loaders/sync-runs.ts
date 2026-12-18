import { createHash } from 'node:crypto';

import { syncRunStatsSchema } from '@acore-wowdb/shared';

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

/** 同一秒内输入完全相同视为同一版本；uk_sync_runs_sync_version 兜底防重 */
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
  // timestamptz 列由库端 now() 写入，与应用进程时区无关
  const rows = await db.query<{ id: number }>(
    `INSERT INTO wowdb_sys_sync_runs
       (sync_version, target_env, status, source_world_anchor, dbc_fingerprint, started_at)
     VALUES ($1, $2, 'running', $3, $4, now())
     RETURNING id`,
    [
      input.syncVersion,
      input.targetEnv,
      input.sourceWorldAnchor.slice(0, 255),
      input.dbcFingerprint.slice(0, 64),
    ],
  );
  return rows[0]!.id;
}

export async function finishSyncRun(
  db: WowDbClient,
  runId: number,
  input: FinishSyncRunInput,
): Promise<void> {
  // 写前校验 stats_json 跨进程契约：已知键类型漂移（如 items 写成字符串）在落库前直接报错
  if (input.statsJson !== null) syncRunStatsSchema.parse(input.statsJson);
  await db.execute(
    `UPDATE wowdb_sys_sync_runs
        SET status = $1, stats_json = $2, duration_ms = $3, finished_at = now()
      WHERE id = $4`,
    [input.status, input.statsJson, Math.round(input.durationMs), runId],
  );
}
