import mysql, { type Pool, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';

export interface MysqlConnConfig {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  readonly database: string;
}

export interface WowDbClient {
  query<T extends object = RowDataPacket>(sql: string, params?: readonly unknown[]): Promise<T[]>;
  execute(sql: string, params?: readonly unknown[]): Promise<ResultSetHeader>;
  /** 批量插入：object 值自动序列化为 JSON 字符串（JSON 列），返回写入行数 */
  insertMany<T extends object>(
    table: string,
    columns: readonly (keyof T & string)[],
    rows: readonly T[],
    batchSize?: number,
  ): Promise<number>;
  close(): Promise<void>;
}

export const DEFAULT_INSERT_BATCH_SIZE = 2000;

/** 仅接受反引号安全的标识符，防止表名 / 列名注入（调用方传入的都是仓库内静态清单） */
function assertIdentifier(name: string): string {
  if (!/^[A-Za-z0-9_]+$/.test(name)) {
    throw new Error(`非法 SQL 标识符：${name}`);
  }
  return `\`${name}\``;
}

export function createWowDb(config: MysqlConnConfig): WowDbClient {
  const pool: Pool = mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    charset: 'utf8mb4',
    decimalNumbers: true,
    connectionLimit: 4,
    dateStrings: false,
    // DATETIME 按 UTC 解释，与 sync-runs 写 UTC_TIMESTAMP(3) 对齐，不受运行机器时区影响
    timezone: 'Z',
    // MySQL 8 默认 caching_sha2_password，内网/本地无 TLS 连接需允许拉取服务端公钥
    allowPublicKeyRetrieval: true,
  });

  const toSqlValue = (value: unknown): unknown => {
    if (value === null || value === undefined) return null;
    if (value instanceof Date) return value;
    if (typeof value === 'object') return JSON.stringify(value);
    return value;
  };

  return {
    async query<T extends object = RowDataPacket>(
      sql: string,
      params: readonly unknown[] = [],
    ): Promise<T[]> {
      const [rows] = await pool.query<RowDataPacket[]>(sql, [...params]);
      return rows as unknown as T[];
    },

    async execute(sql: string, params: readonly unknown[] = []): Promise<ResultSetHeader> {
      const [header] = await pool.query<ResultSetHeader>(sql, [...params]);
      return header;
    },

    async insertMany<T extends object>(
      table: string,
      columns: readonly (keyof T & string)[],
      rows: readonly T[],
      batchSize = DEFAULT_INSERT_BATCH_SIZE,
    ) {
      if (rows.length === 0) return 0;
      const tableSql = assertIdentifier(table);
      const columnsSql = columns.map(assertIdentifier).join(', ');

      let inserted = 0;
      for (let offset = 0; offset < rows.length; offset += batchSize) {
        const chunk = rows
          .slice(offset, offset + batchSize)
          .map((row) => columns.map((column) => toSqlValue(row[column])));
        const [header] = await pool.query<ResultSetHeader>(
          `INSERT INTO ${tableSql} (${columnsSql}) VALUES ?`,
          [chunk],
        );
        inserted += header.affectedRows;
      }
      return inserted;
    },

    async close(): Promise<void> {
      await pool.end();
    },
  };
}
