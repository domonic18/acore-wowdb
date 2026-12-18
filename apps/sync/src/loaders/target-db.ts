import pg, { type Pool, type PoolClient } from 'pg';

export interface PgConnConfig {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  readonly database: string;
}

export interface ExecResult {
  readonly rowCount: number;
}

/** 事务内可用的语句子集（与 WowDbClient 的 query / execute 同签名） */
export type TransactionSql = Pick<WowDbClient, 'query' | 'execute'>;

export interface WowDbClient {
  /** 占位符用 PostgreSQL 的 $1…$n；jsonb 列返回已解析对象，int8 / numeric 返回 number */
  query<T extends object = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<T[]>;
  execute(sql: string, params?: readonly unknown[]): Promise<ExecResult>;
  /** 批量插入：object / array 值序列化为 JSON 文本（jsonb 列），返回写入行数 */
  insertMany<T extends object>(
    table: string,
    columns: readonly (keyof T & string)[],
    rows: readonly T[],
    batchSize?: number,
  ): Promise<number>;
  /** 单事务：fn 内所有语句共用一条连接，抛错即 ROLLBACK（影子表切换依赖） */
  withTransaction<T>(fn: (tx: TransactionSql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export const DEFAULT_INSERT_BATCH_SIZE = 2000;
/** PG 扩展协议单条语句最多 65535 个绑定参数，按列数收紧批大小 */
const MAX_BIND_PARAMS = 60000;

/** 仅接受无需转义的标识符，防止表名 / 列名注入（调用方传入的都是仓库内静态清单） */
export function quoteIdent(name: string): string {
  if (!/^[A-Za-z0-9_]+$/.test(name)) {
    throw new Error(`非法 SQL 标识符：${name}`);
  }
  return `"${name}"`;
}

/** jsonb 列必须拿到 JSON 文本：pg 会把 JS 数组拼成 PG 数组字面量，jsonb 列不接受 */
export function toSqlValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null || value instanceof Date) return value;
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

export function createWowDb(config: PgConnConfig): WowDbClient {
  // pg 默认把 int8 / numeric 解析成字符串，与 packages/db 的 number 类型映射对齐（进程级生效）
  pg.types.setTypeParser(pg.types.builtins.INT8, (value: string) => Number(value));
  pg.types.setTypeParser(pg.types.builtins.NUMERIC, (value: string) => parseFloat(value));

  const pool: Pool = new pg.Pool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    max: 4,
    idleTimeoutMillis: 30_000,
    application_name: 'wowdb-sync',
  });

  return {
    async query<T extends object = Record<string, unknown>>(
      sql: string,
      params: readonly unknown[] = [],
    ): Promise<T[]> {
      const result = await pool.query(sql, params.map(toSqlValue));
      return result.rows as T[];
    },

    async execute(sql: string, params: readonly unknown[] = []): Promise<ExecResult> {
      const result = await pool.query(sql, params.map(toSqlValue));
      return { rowCount: result.rowCount ?? 0 };
    },

    async insertMany<T extends object>(
      table: string,
      columns: readonly (keyof T & string)[],
      rows: readonly T[],
      batchSize = DEFAULT_INSERT_BATCH_SIZE,
    ) {
      if (rows.length === 0) return 0;
      const tableSql = quoteIdent(table);
      const columnsSql = columns.map(quoteIdent).join(', ');
      const chunkSize = Math.max(
        1,
        Math.min(batchSize, Math.floor(MAX_BIND_PARAMS / columns.length)),
      );

      let inserted = 0;
      for (let offset = 0; offset < rows.length; offset += chunkSize) {
        const values: unknown[] = [];
        const tuples = rows
          .slice(offset, offset + chunkSize)
          .map((row) => {
            const slots = columns.map((column) => {
              values.push(toSqlValue(row[column]));
              return `$${values.length}`;
            });
            return `(${slots.join(', ')})`;
          })
          .join(', ');
        const result = await pool.query(
          `INSERT INTO ${tableSql} (${columnsSql}) VALUES ${tuples}`,
          values,
        );
        inserted += result.rowCount ?? 0;
      }
      return inserted;
    },

    async withTransaction<T>(fn: (tx: TransactionSql) => Promise<T>): Promise<T> {
      const client: PoolClient = await pool.connect();
      try {
        await client.query('BEGIN');
        let result: T;
        try {
          result = await fn({
            query: async <U extends object = Record<string, unknown>>(
              sql: string,
              params: readonly unknown[] = [],
            ) => (await client.query(sql, params.map(toSqlValue))).rows as U[],
            execute: async (sql: string, params: readonly unknown[] = []) => ({
              rowCount: (await client.query(sql, params.map(toSqlValue))).rowCount ?? 0,
            }),
          });
        } catch (error) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw error;
        }
        await client.query('COMMIT');
        return result;
      } finally {
        client.release();
      }
    },

    async close(): Promise<void> {
      await pool.end();
    },
  };
}
