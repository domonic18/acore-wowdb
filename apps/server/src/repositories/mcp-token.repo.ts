import type { JsonValue } from '@acore-wowdb/db';
import type { McpScope, McpTokenStatus } from '@acore-wowdb/shared';
import { sql } from 'kysely';

import { getDb } from '../db/kysely.js';

export interface McpTokenRow {
  readonly id: number;
  readonly name: string;
  readonly tokenHash: string;
  readonly tokenPrefix: string;
  readonly status: McpTokenStatus;
  readonly scope: McpScope;
  readonly allowedToolsJson: JsonValue | null;
  readonly qpsLimit: number;
  readonly dailyLimit: number;
  readonly expiresAt: Date | null;
  readonly lastUsedAt: Date | null;
  readonly createdAt: Date;
}

const TOKEN_COLUMNS = [
  'id',
  'name',
  'token_hash',
  'token_prefix',
  'status',
  'scope',
  'allowed_tools_json',
  'qps_limit',
  'daily_limit',
  'expires_at',
  'last_used_at',
  'created_at',
] as const;

type TokenSelectRow = {
  id: number;
  name: string;
  token_hash: string;
  token_prefix: string;
  status: 'active' | 'revoked';
  scope: 'read_public' | 'read_full';
  allowed_tools_json: JsonValue | null;
  qps_limit: number;
  daily_limit: number;
  expires_at: Date | null;
  last_used_at: Date | null;
  created_at: Date;
};

function mapTokenRow(row: TokenSelectRow): McpTokenRow {
  return {
    id: Number(row.id),
    name: row.name,
    tokenHash: row.token_hash,
    tokenPrefix: row.token_prefix,
    status: row.status,
    scope: row.scope,
    allowedToolsJson: row.allowed_tools_json,
    qpsLimit: Number(row.qps_limit),
    dailyLimit: Number(row.daily_limit),
    expiresAt: row.expires_at,
    lastUsedAt: row.last_used_at,
    createdAt: row.created_at,
  };
}

export async function findMcpTokenByHash(hash: string): Promise<McpTokenRow | null> {
  const row = await getDb()
    .selectFrom('wowdb_sys_mcp_tokens')
    .select(TOKEN_COLUMNS)
    .where('token_hash', '=', hash)
    .executeTakeFirst();
  return row ? mapTokenRow(row) : null;
}

export async function findMcpTokenById(id: number): Promise<McpTokenRow | null> {
  const row = await getDb()
    .selectFrom('wowdb_sys_mcp_tokens')
    .select(TOKEN_COLUMNS)
    .where('id', '=', id)
    .executeTakeFirst();
  return row ? mapTokenRow(row) : null;
}

export async function listMcpTokens(): Promise<McpTokenRow[]> {
  const rows = await getDb()
    .selectFrom('wowdb_sys_mcp_tokens')
    .select(TOKEN_COLUMNS)
    .orderBy('id', 'desc')
    .execute();
  return rows.map(mapTokenRow);
}

export interface InsertMcpTokenInput {
  readonly name: string;
  readonly tokenHash: string;
  readonly tokenPrefix: string;
  readonly scope: McpScope;
  readonly allowedToolsJson: readonly string[] | null;
  readonly qpsLimit: number;
  readonly dailyLimit: number;
  readonly expiresAt: Date | null;
}

export async function insertMcpToken(input: InsertMcpTokenInput): Promise<McpTokenRow> {
  const result = await getDb()
    .insertInto('wowdb_sys_mcp_tokens')
    .values({
      name: input.name,
      token_hash: input.tokenHash,
      token_prefix: input.tokenPrefix,
      status: 'active',
      scope: input.scope,
      allowed_tools_json:
        input.allowedToolsJson === null ? null : JSON.stringify(input.allowedToolsJson),
      qps_limit: input.qpsLimit,
      daily_limit: input.dailyLimit,
      expires_at: input.expiresAt,
      // 默认值 CURRENT_TIMESTAMP(3) 跟随数据库会话时区，这里显式写 UTC 与全仓约定保持一致
      created_at: sql<Date>`UTC_TIMESTAMP(3)`,
    })
    .executeTakeFirstOrThrow();
  const row = await findMcpTokenById(Number(result.insertId));
  if (!row) {
    throw new Error('插入 MCP 令牌后未能读回记录');
  }
  return row;
}

/** 轮换密钥：替换哈希与掩码串并恢复 active；令牌不存在返回 null */
export async function rotateMcpTokenSecret(
  id: number,
  tokenHash: string,
  tokenPrefix: string,
): Promise<McpTokenRow | null> {
  const existing = await findMcpTokenById(id);
  if (!existing) return null;
  await getDb()
    .updateTable('wowdb_sys_mcp_tokens')
    .set({ token_hash: tokenHash, token_prefix: tokenPrefix, status: 'active' })
    .where('id', '=', id)
    .execute();
  return findMcpTokenById(id);
}

/** 吊销令牌（幂等）：不存在返回 null */
export async function revokeMcpToken(id: number): Promise<McpTokenRow | null> {
  const existing = await findMcpTokenById(id);
  if (!existing) return null;
  await getDb()
    .updateTable('wowdb_sys_mcp_tokens')
    .set({ status: 'revoked' })
    .where('id', '=', id)
    .execute();
  return findMcpTokenById(id);
}

/** 回写最近使用时间：DATETIME 按 UTC 解释，写入侧统一 UTC_TIMESTAMP(3) */
export async function touchMcpTokenUsed(id: number): Promise<void> {
  await getDb()
    .updateTable('wowdb_sys_mcp_tokens')
    .set({ last_used_at: sql<Date>`UTC_TIMESTAMP(3)` })
    .where('id', '=', id)
    .execute();
}
