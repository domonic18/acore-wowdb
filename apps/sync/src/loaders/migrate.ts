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
  /** 是否已给运行时角色 wowdb_app 授予控制表写权限（角色不存在的环境——如本地用超级用户直连——为 false） */
  readonly runtimeGrants: boolean;
}

/** 线上运行时角色（docker/postgres/init/01-init.sh 建库时创建）：SELECT / 序列 USAGE 来自建库时的默认权限，控制表的写权限只能等表建好后在这里补 */
const RUNTIME_ROLE = 'wowdb_app';

/** 已存在对象的 SQLSTATE：表（42P07）、列（42701）、索引 / 序列等对象（42712）；DDL 全部 IF NOT EXISTS，正常不会触发 */
const IDEMPOTENT_SQLSTATES: ReadonlySet<string> = new Set(['42P07', '42701', '42712']);

function sqlStateOf(error: unknown): string | undefined {
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/** pg_bigm 缺失时中文 2-gram GIN 索引建不出来，先于任何 DDL 明确报错而不是留半个库 */
async function assertBigmInstalled(db: WowDbClient): Promise<void> {
  const rows = await db.query<{ present: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_bigm') AS present`,
  );
  if (!rows[0]?.present) {
    throw new Error(
      '目标库缺少 pg_bigm 扩展（wowdb_search_index 的中文 2-gram GIN 索引依赖它）：请以超级用户执行 CREATE EXTENSION pg_bigm 后重试',
    );
  }
}

/** GRANT 幂等；执行者须是表 owner（wowdb_sync）或超级用户，角色不存在时跳过 */
async function ensureRuntimeGrants(db: WowDbClient): Promise<boolean> {
  const rows = await db.query<{ present: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS present',
    [RUNTIME_ROLE],
  );
  if (!rows[0]?.present) return false;
  // 令牌 CLI（create / rotate / revoke / cleanup）与函数进程同用运行时角色：tokens 要 INSERT，audit 的 DELETE 只供 cleanup 清理旧行
  await db.execute(`GRANT INSERT, SELECT, DELETE ON TABLE wowdb_sys_mcp_audit TO ${RUNTIME_ROLE}`);
  await db.execute(`GRANT INSERT, SELECT, UPDATE ON TABLE wowdb_sys_mcp_tokens TO ${RUNTIME_ROLE}`);
  // 系统配置：函数进程读（SELECT），`make config` CLI 写（INSERT / UPDATE / DELETE），与函数共用运行时角色
  await db.execute(
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE wowdb_sys_config TO ${RUNTIME_ROLE}`,
  );
  return true;
}

/** 按文件名顺序应用 migrations/*.sql；重复执行靠 IF NOT EXISTS 幂等，已存在对象的 SQLSTATE 视为跳过 */
export async function migrateWowDb(
  db: WowDbClient,
  dir: string = resolveMigrationsDir(),
): Promise<MigrateResult> {
  await assertBigmInstalled(db);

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
        if (IDEMPOTENT_SQLSTATES.has(sqlStateOf(error) ?? '')) {
          skippedExisting++;
          continue;
        }
        throw new Error(`迁移 ${file} 失败：${(error as Error).message}`, { cause: error });
      }
    }
  }

  const rows = await db.query<{ table_name: string }>(
    `SELECT tablename AS table_name FROM pg_tables
      WHERE schemaname = current_schema() AND tablename LIKE 'wowdb\\_%'`,
  );
  const existing = new Set(rows.map((row) => row.table_name));
  const tableCount = ALL_TABLES.filter((table) => existing.has(table)).length;
  if (tableCount !== ALL_TABLES.length) {
    const missing = ALL_TABLES.filter((table) => !existing.has(table));
    throw new Error(`迁移后缺少 ${missing.length} 张表：${missing.join(', ')}`);
  }

  const runtimeGrants = await ensureRuntimeGrants(db);

  return { files, appliedStatements, skippedExisting, tableCount, runtimeGrants };
}
