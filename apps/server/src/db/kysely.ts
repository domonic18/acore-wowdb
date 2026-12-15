import type { Database } from '@acore-wowdb/db';
import { Kysely, MysqlDialect } from 'kysely';
import { createPool } from 'mysql2';

import { env } from '../config/env.js';

let db: Kysely<Database> | undefined;

/**
 * 惰性建连：SCF 冷启动不触发 TCP 握手，首个查询才建池。
 * `decimalNumbers: true` 是 packages/db 类型映射（DECIMAL → number）的前置条件。
 */
export function getDb(): Kysely<Database> {
  if (!db) {
    const pool = createPool({
      host: env.WOWDB_MYSQL_HOST,
      port: env.WOWDB_MYSQL_PORT,
      user: env.WOWDB_MYSQL_USER,
      password: env.WOWDB_MYSQL_PASSWORD,
      database: env.WOWDB_MYSQL_DATABASE,
      charset: 'utf8mb4',
      connectionLimit: 5,
      maxIdle: 2,
      idleTimeout: 30000,
      decimalNumbers: true,
      // DATETIME 无时区：统一按 UTC 解释，与 sync 写 UTC_TIMESTAMP(3) 对齐，不受容器时区影响
      timezone: 'Z',
      // MySQL 8 默认 caching_sha2_password，内网/本地无 TLS 连接需允许拉取服务端公钥
      allowPublicKeyRetrieval: true,
    });
    db = new Kysely<Database>({ dialect: new MysqlDialect({ pool }) });
  }
  return db;
}

export async function closeDb(): Promise<void> {
  if (!db) return;
  await db.destroy();
  db = undefined;
}
