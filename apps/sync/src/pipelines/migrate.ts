import type { Logger } from 'pino';

import { migrateWowDb, type MigrateOptions } from '../loaders/migrate.js';
import type { WowDbClient } from '../loaders/target-db.js';

export async function runMigrate(
  wowDb: WowDbClient,
  log: Logger,
  options: Pick<MigrateOptions, 'runtimeRole'>,
): Promise<void> {
  const result = await migrateWowDb(wowDb, options);
  if (result.ftIndexMode === 'none') {
    log.warn(
      { skippedFtIndexes: result.skippedFtIndexes, note: result.ftIndexNote },
      '全文检索索引未建立：中文包含检索退化为顺序扫描，装好 pg_trgm / pg_bigm 后重跑 migrate 即可补建',
    );
  }
  log.info(
    {
      files: result.files,
      applied: result.appliedStatements,
      skippedExisting: result.skippedExisting,
      tables: result.tableCount,
      runtimeGrants: result.runtimeGrants,
      ftIndexMode: result.ftIndexMode,
    },
    '迁移完成',
  );
}
