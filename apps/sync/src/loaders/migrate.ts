import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { ALL_TABLES } from '@acore-wowdb/db';

import type { WowDbClient } from './target-db.js';

const require = createRequire(import.meta.url);

/** 通过包 exports 的 `./migrations/*` 定位 DDL 目录，避免硬编码 workspace 相对路径 */
export function resolveMigrationsDir(): string {
  return dirname(require.resolve('@acore-wowdb/db/migrations/002_sys_tables.sql'));
}

/** 去掉 `--` 行注释后按分号切分；DDL 中不含字符串内分号与存储过程体 */
export function splitSqlStatements(sql: string): string[] {
  const withoutComments = sql
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');
  return withoutComments
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

export interface MigrateResult {
  readonly files: readonly string[];
  readonly appliedStatements: number;
  readonly skippedExisting: number;
  readonly tableCount: number;
}

const ER_TABLE_EXISTS = 1050;
const ER_DUP_FIELDNAME = 1060;
const ER_DUP_KEYNAME = 1061;

/** 按文件名顺序应用 migrations/*.sql；表已存在（1050）、列已存在（1060）与索引已存在（1061）视为幂等跳过 */
export async function migrateWowDb(
  db: WowDbClient,
  dir: string = resolveMigrationsDir(),
): Promise<MigrateResult> {
  const files = (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort();
  let appliedStatements = 0;
  let skippedExisting = 0;

  for (const file of files) {
    const sql = await readFile(join(dir, file), 'utf8');
    for (const statement of splitSqlStatements(sql)) {
      try {
        await db.execute(statement);
        appliedStatements++;
      } catch (error) {
        const errno = (error as { errno?: number }).errno;
        if (errno === ER_TABLE_EXISTS || errno === ER_DUP_FIELDNAME || errno === ER_DUP_KEYNAME) {
          skippedExisting++;
          continue;
        }
        throw new Error(`迁移 ${file} 失败：${(error as Error).message}`, { cause: error });
      }
    }
  }

  const rows = await db.query<{ table_name: string }>(
    `SELECT TABLE_NAME AS table_name FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME LIKE 'wowdb\\_%'`,
  );
  const existing = new Set(rows.map((row) => row.table_name));
  const tableCount = ALL_TABLES.filter((table) => existing.has(table)).length;
  if (tableCount !== ALL_TABLES.length) {
    const missing = ALL_TABLES.filter((table) => !existing.has(table));
    throw new Error(`迁移后缺少 ${missing.length} 张表：${missing.join(', ')}`);
  }

  return { files, appliedStatements, skippedExisting, tableCount };
}
