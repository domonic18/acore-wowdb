import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';

export interface MysqlConnConfig {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  readonly database: string;
}

export interface WorldDbClient {
  /** 严格只读查询：仅允许单条 SELECT 语句 */
  query<T extends object = RowDataPacket>(sql: string, params?: readonly unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

const LEADING_COMMENT_OR_SPACE = /^(?:\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)*/;
const READONLY_PREFIX = /^SELECT\b/i;

/** 校验 SQL 必须为单条 SELECT，配合数据库只读账号形成双层防线 */
export function assertReadonlySelect(sql: string): void {
  const stripped = sql.replace(LEADING_COMMENT_OR_SPACE, '').trim();
  if (!READONLY_PREFIX.test(stripped)) {
    throw new Error(`源库只允许 SELECT 查询，已拦截非法语句：${stripped.slice(0, 60)}`);
  }
  const withoutTrailingSemicolon = stripped.replace(/;\s*$/, '');
  if (withoutTrailingSemicolon.includes(';')) {
    throw new Error('源库禁止多语句查询');
  }
}

export function createWorldDb(config: MysqlConnConfig): WorldDbClient {
  const pool: Pool = mysql.createPool({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    charset: 'utf8mb4',
    decimalNumbers: true,
    connectionLimit: 4,
    multipleStatements: false,
    // MySQL 8 默认 caching_sha2_password，内网/本地无 TLS 连接需允许拉取服务端公钥
    allowPublicKeyRetrieval: true,
  });

  return {
    async query<T extends object = RowDataPacket>(
      sql: string,
      params: readonly unknown[] = [],
    ): Promise<T[]> {
      assertReadonlySelect(sql);
      const [rows] = await pool.query<RowDataPacket[]>(sql, [...params]);
      return rows as unknown as T[];
    },
    async close(): Promise<void> {
      await pool.end();
    },
  };
}
