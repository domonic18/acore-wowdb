import { readdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { ALL_TABLES } from '@acore-wowdb/db';

import { quoteIdent, type WowDbClient } from './target-db.js';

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

/** 全文索引落法：bigm = DDL 原样；trgm = ft_* 的操作符类换 gin_trgm_ops；none = 跳过 ft_* 建索引 */
export type FtIndexMode = 'bigm' | 'trgm' | 'none';

export interface MigrateOptions {
  /** migrations 目录，缺省取 @acore-wowdb/db 包内目录 */
  readonly migrationsDir?: string;
  /** 表齐后授予控制表写权限的运行时角色（env.WOWDB_RUNTIME_ROLE）；库中不存在则跳过 */
  readonly runtimeRole: string;
}

export interface MigrateResult {
  readonly files: readonly string[];
  readonly appliedStatements: number;
  readonly skippedExisting: number;
  readonly tableCount: number;
  /** 是否已给运行时角色授予控制表写权限（角色不存在的环境——如本地用超级用户直连——为 false） */
  readonly runtimeGrants: boolean;
  readonly ftIndexMode: FtIndexMode;
  /** none 档跳过的 ft_* 索引名（DDL 顺序），其余档为空数组 */
  readonly skippedFtIndexes: readonly string[];
  /** none 档的原因（CREATE EXTENSION pg_trgm 失败的 SQLSTATE 与摘要），其余档为 null */
  readonly ftIndexNote: string | null;
}

/** 已存在对象的 SQLSTATE：表（42P07）、列（42701）、索引 / 序列等对象（42712）；DDL 全部 IF NOT EXISTS，正常不会触发 */
const IDEMPOTENT_SQLSTATES: ReadonlySet<string> = new Set(['42P07', '42701', '42712']);

function sqlStateOf(error: unknown): string | undefined {
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

const BIGM_OPCLASS = 'gin_bigm_ops';
/** 只有 ft_* 全文索引语句允许携带 bigm 操作符类；其它语句出现即视为 DDL 漂移，宁可报错也不静默改写 */
const FT_INDEX_STATEMENT =
  /^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS (ft_\w+) ON wowdb_search_index USING gin \(/i;

/**
 * pg_bigm 是性能增强而非正确性依赖（服务端只发 LIKE / ILIKE），按 pg_bigm → pg_trgm → none 探测。
 * pg_trgm 是 PG 13+ 的 trusted 扩展，对库有 CREATE 权限即可装；装不上（42501 无权限 / 58P01 无扩展文件）只降级不阻塞。
 * trgm 是 3-gram：≥ 3 字的包含检索走 GIN，2 字中文词退化为顺序扫描
 */
async function resolveFtIndexMode(
  db: WowDbClient,
): Promise<{ mode: FtIndexMode; note: string | null }> {
  const rows = await db.query<{ extname: string }>(
    `SELECT extname FROM pg_extension WHERE extname IN ('pg_bigm', 'pg_trgm')`,
  );
  const installed = new Set(rows.map((row) => row.extname));
  if (installed.has('pg_bigm')) return { mode: 'bigm', note: null };
  if (installed.has('pg_trgm')) return { mode: 'trgm', note: null };
  try {
    await db.execute('CREATE EXTENSION IF NOT EXISTS pg_trgm');
    return { mode: 'trgm', note: null };
  } catch (error) {
    return {
      mode: 'none',
      note: `CREATE EXTENSION pg_trgm 失败（${sqlStateOf(error) ?? '无 SQLSTATE'}）：${(error as Error).message}`,
    };
  }
}

/** bigm 原样；trgm 只在 ft_* GIN 索引语句内换操作符类；none 返回 null（索引名由调用方用 FT_INDEX_STATEMENT 捕获） */
export function adaptFtIndexStatement(statement: string, mode: FtIndexMode): string | null {
  if (mode === 'bigm' || !statement.includes(BIGM_OPCLASS)) return statement;
  if (!FT_INDEX_STATEMENT.test(statement)) {
    throw new Error(`预期 ft_* GIN 索引语句出现 ${BIGM_OPCLASS}：${statement.slice(0, 80)}`);
  }
  return mode === 'trgm' ? statement.replace(/\bgin_bigm_ops\b/g, 'gin_trgm_ops') : null;
}

/** GRANT 幂等；执行者须是表 owner（wowdb_sync）或超级用户，角色不存在时跳过 */
async function ensureRuntimeGrants(db: WowDbClient, runtimeRole: string): Promise<boolean> {
  const rows = await db.query<{ present: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS present',
    [runtimeRole],
  );
  if (!rows[0]?.present) return false;
  const role = quoteIdent(runtimeRole);
  // 令牌 CLI（create / rotate / revoke / cleanup）与函数进程同用运行时角色：tokens 要 INSERT，audit 的 DELETE 只供 cleanup 清理旧行
  await db.execute(`GRANT INSERT, SELECT, DELETE ON TABLE wowdb_sys_mcp_audit TO ${role}`);
  await db.execute(`GRANT INSERT, SELECT, UPDATE ON TABLE wowdb_sys_mcp_tokens TO ${role}`);
  // 系统配置：函数进程读（SELECT），`make config` CLI 写（INSERT / UPDATE / DELETE），与函数共用运行时角色
  await db.execute(`GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE wowdb_sys_config TO ${role}`);
  return true;
}

/** 按文件名顺序应用 migrations/*.sql；重复执行靠 IF NOT EXISTS 幂等，已存在对象的 SQLSTATE 视为跳过 */
export async function migrateWowDb(
  db: WowDbClient,
  options: MigrateOptions,
): Promise<MigrateResult> {
  // 非法角色名在任何 DDL 之前报错；ensureRuntimeGrants 在 DDL 之后才用到它，那时再炸就留下半个库
  quoteIdent(options.runtimeRole);
  const { mode: ftIndexMode, note: ftIndexNote } = await resolveFtIndexMode(db);
  const dir = options.migrationsDir ?? resolveMigrationsDir();

  const files = (await readdir(dir)).filter((name) => name.endsWith('.sql')).sort();
  let appliedStatements = 0;
  let skippedExisting = 0;
  const skippedFtIndexes: string[] = [];

  for (const file of files) {
    const sql = await readFile(join(dir, file), 'utf8');
    for (const statement of splitSqlStatements(sql)) {
      const adapted = adaptFtIndexStatement(statement, ftIndexMode);
      if (adapted === null) {
        skippedFtIndexes.push(FT_INDEX_STATEMENT.exec(statement)![1]!);
        continue;
      }
      try {
        await db.execute(adapted);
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

  const runtimeGrants = await ensureRuntimeGrants(db, options.runtimeRole);

  return {
    files,
    appliedStatements,
    skippedExisting,
    tableCount,
    runtimeGrants,
    ftIndexMode,
    skippedFtIndexes,
    ftIndexNote,
  };
}
