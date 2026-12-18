import type { Database } from '@acore-wowdb/db';
import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';

import { env } from '../config/env.js';

let db: Kysely<Database> | undefined;

/**
 * 惰性建连：SCF 冷启动不触发 TCP 握手，首个查询才建池。
 * int8 / numeric 默认返回字符串，注册解析器对齐 packages/db 类型映射（bigint / numeric → number）；
 * timestamptz 由 pg 解析为 Date（UTC 瞬时，不依赖会话时区）。
 */
export function getDb(): Kysely<Database> {
  if (!db) {
    pg.types.setTypeParser(pg.types.builtins.INT8, (value: string) => Number(value));
    pg.types.setTypeParser(pg.types.builtins.NUMERIC, (value: string) => parseFloat(value));

    const pool = new pg.Pool({
      host: env.WOWDB_PG_HOST,
      port: env.WOWDB_PG_PORT,
      user: env.WOWDB_PG_USER,
      password: env.WOWDB_PG_PASSWORD,
      database: env.WOWDB_PG_DATABASE,
      max: 5,
      idleTimeoutMillis: 30_000,
      application_name: 'wowdb-server',
    });
    db = new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
  }
  return db;
}

export async function closeDb(): Promise<void> {
  if (!db) return;
  await db.destroy();
  db = undefined;
}
