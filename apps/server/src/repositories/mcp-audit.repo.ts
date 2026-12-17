import type { McpAuditRecord } from '@acore-wowdb/shared';
import { sql } from 'kysely';

import { getDb } from '../db/kysely.js';

export async function insertMcpAudit(record: McpAuditRecord): Promise<void> {
  await getDb()
    .insertInto('wowdb_sys_mcp_audit')
    .values({
      token_id: record.tokenId,
      token_name: record.tokenName,
      tool_name: record.toolName,
      args_summary: record.argsSummary,
      is_ok: record.isOk ? 1 : 0,
      error_code: record.errorCode,
      result_count: record.resultCount,
      duration_ms: record.durationMs,
      client_ip: record.clientIp,
      // 默认值 CURRENT_TIMESTAMP(3) 跟随数据库会话时区，这里显式写 UTC 与全仓约定保持一致
      created_at: sql<Date>`UTC_TIMESTAMP(3)`,
    })
    .execute();
}

export interface TokenAuditSummaryRow {
  readonly tokenId: number | null;
  readonly tokenName: string;
  readonly totalCalls: number;
  readonly okCalls: number;
  readonly errorCalls: number;
  readonly avgDurationMs: number | null;
  readonly lastCalledAt: Date | null;
}

export async function summarizeAuditByToken(since: Date): Promise<TokenAuditSummaryRow[]> {
  const rows = await getDb()
    .selectFrom('wowdb_sys_mcp_audit')
    .select((eb) => [
      'token_id',
      'token_name',
      eb.fn.countAll<number>().as('total_calls'),
      eb.fn
        .sum<number>(sql<number>`CASE WHEN ${eb.ref('is_ok')} = 1 THEN 1 ELSE 0 END`)
        .as('ok_calls'),
      eb.fn
        .sum<number>(sql<number>`CASE WHEN ${eb.ref('is_ok')} = 0 THEN 1 ELSE 0 END`)
        .as('error_calls'),
      eb.fn.avg<number>('duration_ms').as('avg_duration_ms'),
      eb.fn.max<Date>('created_at').as('last_called_at'),
    ])
    .where('created_at', '>=', since)
    .groupBy(['token_id', 'token_name'])
    .orderBy('total_calls', 'desc')
    .execute();
  return rows.map((row) => ({
    tokenId: row.token_id === null ? null : Number(row.token_id),
    tokenName: row.token_name,
    totalCalls: Number(row.total_calls ?? 0),
    okCalls: Number(row.ok_calls ?? 0),
    errorCalls: Number(row.error_calls ?? 0),
    avgDurationMs: row.avg_duration_ms === null ? null : Number(row.avg_duration_ms),
    lastCalledAt: row.last_called_at,
  }));
}

export interface ToolAuditSummaryRow {
  readonly toolName: string;
  readonly totalCalls: number;
  readonly okCalls: number;
  readonly errorCalls: number;
  readonly avgDurationMs: number | null;
  readonly lastCalledAt: Date | null;
}

export async function summarizeAuditByTool(
  tokenId: number,
  since: Date,
): Promise<ToolAuditSummaryRow[]> {
  const rows = await getDb()
    .selectFrom('wowdb_sys_mcp_audit')
    .select((eb) => [
      'tool_name',
      eb.fn.countAll<number>().as('total_calls'),
      eb.fn
        .sum<number>(sql<number>`CASE WHEN ${eb.ref('is_ok')} = 1 THEN 1 ELSE 0 END`)
        .as('ok_calls'),
      eb.fn
        .sum<number>(sql<number>`CASE WHEN ${eb.ref('is_ok')} = 0 THEN 1 ELSE 0 END`)
        .as('error_calls'),
      eb.fn.avg<number>('duration_ms').as('avg_duration_ms'),
      eb.fn.max<Date>('created_at').as('last_called_at'),
    ])
    .where('token_id', '=', tokenId)
    .where('created_at', '>=', since)
    .groupBy('tool_name')
    .orderBy('total_calls', 'desc')
    .execute();
  return rows.map((row) => ({
    toolName: row.tool_name,
    totalCalls: Number(row.total_calls ?? 0),
    okCalls: Number(row.ok_calls ?? 0),
    errorCalls: Number(row.error_calls ?? 0),
    avgDurationMs: row.avg_duration_ms === null ? null : Number(row.avg_duration_ms),
    lastCalledAt: row.last_called_at,
  }));
}

export async function deleteAuditBefore(cutoff: Date): Promise<number> {
  const result = await getDb()
    .deleteFrom('wowdb_sys_mcp_audit')
    .where('created_at', '<', cutoff)
    .executeTakeFirst();
  return Number(result.numDeletedRows);
}
