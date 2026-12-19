import type { Logger } from 'pino';

import {
  carryOverCounts,
  insertCarryOver,
  readCarryOver,
  totalCarryOverRows,
  type CarryOverBundle,
  type CarryOverOwners,
} from './carry-over.js';
import {
  QualityGateError,
  runQualityGate,
  type QualityGateInput,
  type QualityGateResult,
} from './quality-gate.js';
import { dropShadowTables, recreateShadowTables } from './shadow-tables.js';
import { finishSyncRun } from './sync-runs.js';
import { switchShadowTables } from './switch.js';
import type { WowDbClient } from './target-db.js';
import { publishSyncVersion } from './version-key.js';

export interface EntitySyncResult {
  readonly runId: number;
  readonly syncVersion: string;
  readonly gate: QualityGateResult;
  readonly durationMs: number;
  readonly redisPublished: boolean;
  readonly stats: Readonly<Record<string, unknown>>;
}

/** write 回调产出：守卫入参（tables / carryOverCounts 由 runEntitySync 补齐）+ 附加 stats + 写入日志字段 */
export interface EntitySyncWriteResult {
  readonly gate: Omit<QualityGateInput, 'tables' | 'carryOverCounts'>;
  readonly stats?: Readonly<Record<string, unknown>>;
  readonly writeLog?: Readonly<Record<string, unknown>>;
}

export interface EntitySyncSpec {
  readonly wowDb: WowDbClient;
  readonly log: Logger;
  readonly scopeTables: readonly string[];
  readonly owners: CarryOverOwners;
  readonly syncVersion: string;
  readonly runId: number;
  readonly startedAt: number;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  readonly successMessage: string;
  /** 失败行 stats_json 除 error 外的追加字段（各管道口径不一） */
  readonly failedExtra?: Readonly<Record<string, unknown>>;
  /** carry-over 读取后的过滤（如物品管道剔除引用本轮不存在物品的行） */
  readonly transformCarryOver?: (bundle: CarryOverBundle) => CarryOverBundle;
  /** 影子表已重建：构建记录并写主表（共享表 carry-over 行由 runEntitySync 随后写入） */
  readonly write: (carryOver: CarryOverBundle) => Promise<EntitySyncWriteResult>;
}

/**
 * 实体同步管道的写入后半段：读 carry-over → 影子表重建 → 主表写入 → carry-over 写入 →
 * 质量守卫 → 原子切表 → 刷新版本键 → 记录 sync_run；失败时删除影子表并标记 failed，绝不切表。
 */
export async function runEntitySync(spec: EntitySyncSpec): Promise<EntitySyncResult> {
  const { wowDb, log, scopeTables, runId, syncVersion, startedAt } = spec;

  try {
    const read = await readCarryOver(wowDb, spec.owners);
    const carryOver = spec.transformCarryOver ? spec.transformCarryOver(read) : read;

    await recreateShadowTables(wowDb, scopeTables);
    const built = await spec.write(carryOver);
    await insertCarryOver(wowDb, carryOver);
    log.info({ carryOver: totalCarryOverRows(carryOver), ...built.writeLog }, '影子表写入完成');

    const gate = await runQualityGate(wowDb, {
      ...built.gate,
      tables: scopeTables,
      carryOverCounts: carryOverCounts(carryOver),
    });
    for (const warning of gate.warnings) log.warn(warning);
    if (!gate.passed) throw new QualityGateError(gate.errors);

    await switchShadowTables(wowDb, scopeTables);
    log.info({ tables: scopeTables }, '原子切表完成');

    const redisPublished = await publishSyncVersion(
      spec.redisUrl,
      spec.redisKeyPrefix,
      syncVersion,
    );

    const durationMs = Date.now() - startedAt;
    const stats = {
      ...gate.metrics,
      ...built.stats,
      warnings: gate.warnings,
      redisPublished,
    };
    await finishSyncRun(wowDb, runId, { status: 'succeeded', statsJson: stats, durationMs });
    log.info({ syncVersion, runId, durationMs, redisPublished }, spec.successMessage);

    return { runId, syncVersion, gate, durationMs, redisPublished, stats };
  } catch (error) {
    await dropShadowTables(wowDb, scopeTables).catch((cleanupError: unknown) => {
      log.error({ err: cleanupError }, '清理影子表失败');
    });
    const durationMs = Date.now() - startedAt;
    await finishSyncRun(wowDb, runId, {
      status: 'failed',
      statsJson: {
        error: error instanceof Error ? error.message : String(error),
        ...spec.failedExtra,
      },
      durationMs,
    }).catch((updateError: unknown) => {
      log.error({ err: updateError }, '更新 sync_run 状态失败');
    });
    throw error;
  }
}
