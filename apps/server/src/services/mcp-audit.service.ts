import { mcpAuditRecordSchema, type McpAuditRecord } from '@acore-wowdb/shared';

import { logger } from '../middleware/logger.js';
import * as auditRepo from '../repositories/mcp-audit.repo.js';
import { getSystemConfig } from './system-config.service.js';

const ARGS_SUMMARY_MAX = 255;
const SENSITIVE_KEY_RE = /token|secret|password|authorization|cookie/i;
const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_AUDIT_RETENTION_DAYS = 90;

function stripSensitive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSensitive);
  if (value === null || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(key)) continue;
    out[key] = stripSensitive(item);
  }
  return out;
}

/** 审计入参摘要：脱敏敏感键并截断到 255 字符，避免长参数撑爆表行 */
export function summarizeArgs(args: unknown): string {
  let text: string;
  try {
    text = JSON.stringify(stripSensitive(args ?? {})) ?? '{}';
  } catch {
    text = '{}';
  }
  return text.length > ARGS_SUMMARY_MAX ? text.slice(0, ARGS_SUMMARY_MAX) : text;
}

/**
 * 同步审计写入：SCF 下响应后实例可能冻结，必须 await；500ms 超时或写库失败降级 pino stdout JSON。
 * 任何失败都不向调用方抛出，不阻塞主响应。
 */
export async function writeMcpAudit(record: McpAuditRecord): Promise<void> {
  const parsed = mcpAuditRecordSchema.parse(record);
  const { mcpAuditTimeoutMs } = await getSystemConfig();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      auditRepo.insertMcpAudit(parsed),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('MCP 审计写入超时')), mcpAuditTimeoutMs);
      }),
    ]);
  } catch (error) {
    logger.warn({ err: error, mcpAudit: parsed }, 'MCP 审计写入失败，已降级到 stdout 结构化日志');
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export interface TokenUsageSummary {
  readonly tokenId: number | null;
  readonly tokenName: string;
  readonly totalCalls: number;
  readonly okCalls: number;
  readonly errorCalls: number;
  readonly avgDurationMs: number | null;
  readonly lastCalledAt: string | null;
}

export async function summarizeTokenUsage(days: number): Promise<TokenUsageSummary[]> {
  const since = new Date(Date.now() - days * DAY_MS);
  const rows = await auditRepo.summarizeAuditByToken(since);
  return rows.map((row) => ({
    ...row,
    avgDurationMs: row.avgDurationMs === null ? null : Math.round(row.avgDurationMs),
    lastCalledAt: row.lastCalledAt?.toISOString() ?? null,
  }));
}

export interface ToolUsageSummary {
  readonly toolName: string;
  readonly totalCalls: number;
  readonly okCalls: number;
  readonly errorCalls: number;
  readonly avgDurationMs: number | null;
  readonly lastCalledAt: string | null;
}

export async function summarizeToolUsage(
  tokenId: number,
  days: number,
): Promise<ToolUsageSummary[]> {
  const since = new Date(Date.now() - days * DAY_MS);
  const rows = await auditRepo.summarizeAuditByTool(tokenId, since);
  return rows.map((row) => ({
    ...row,
    avgDurationMs: row.avgDurationMs === null ? null : Math.round(row.avgDurationMs),
    lastCalledAt: row.lastCalledAt?.toISOString() ?? null,
  }));
}

/** 清理早于留存期的审计行（默认 90 天），返回删除行数 */
export async function cleanupExpiredAudit(
  retentionDays = DEFAULT_AUDIT_RETENTION_DAYS,
): Promise<number> {
  const cutoff = new Date(Date.now() - retentionDays * DAY_MS);
  return auditRepo.deleteAuditBefore(cutoff);
}
