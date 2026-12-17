import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import type { JsonValue } from '@acore-wowdb/db';
import {
  MCP_TOKEN_PATTERN,
  MCP_TOKEN_PREFIX,
  mcpTokenInfoSchema,
  mcpToolNameSchema,
  type McpScope,
  type McpTokenInfo,
  type McpToolName,
} from '@acore-wowdb/shared';
import { z } from 'zod';

import { env } from '../config/env.js';
import { getReadyRedis } from '../db/redis.js';
import { AppError } from '../errors/app-error.js';
import { logger } from '../middleware/logger.js';
import * as tokenRepo from '../repositories/mcp-token.repo.js';

export interface GeneratedTokenSecret {
  readonly plaintext: string;
  readonly hash: string;
  readonly prefix: string;
}

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/** 前缀 acwdb_mcp_ + 24 字节 base64url（32 字符）；掩码展示串只露首尾各 4 位 */
export function generateTokenSecret(): GeneratedTokenSecret {
  const plaintext = `${MCP_TOKEN_PREFIX}${randomBytes(24).toString('base64url')}`;
  const body = plaintext.slice(MCP_TOKEN_PREFIX.length);
  const prefix = `${MCP_TOKEN_PREFIX}${body.slice(0, 4)}••••${body.slice(-4)}`;
  return { plaintext, hash: sha256Hex(plaintext), prefix };
}

const allowedToolsSchema = z.array(mcpToolNameSchema);

function parseAllowedTools(raw: JsonValue | null): McpToolName[] | null {
  if (raw === null) return null;
  let parsed: unknown = raw;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  const result = allowedToolsSchema.safeParse(parsed);
  return result.success ? result.data : null;
}

function toTokenInfo(row: tokenRepo.McpTokenRow): McpTokenInfo {
  return mcpTokenInfoSchema.parse({
    id: row.id,
    name: row.name,
    tokenPrefix: row.tokenPrefix,
    status: row.status,
    scope: row.scope,
    allowedTools: parseAllowedTools(row.allowedToolsJson),
    qpsLimit: row.qpsLimit,
    dailyLimit: row.dailyLimit,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  });
}

export interface CreateMcpTokenInput {
  readonly name: string;
  readonly scope: McpScope;
  readonly allowedTools: readonly McpToolName[] | null;
  readonly qpsLimit: number;
  readonly dailyLimit: number;
  readonly expiresAt: Date | null;
}

export interface IssuedMcpToken {
  readonly token: McpTokenInfo;
  /** 明文仅创建 / 轮换时输出一次，数据库只存哈希 */
  readonly plaintext: string;
}

function normalizeName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 64) {
    throw AppError.badRequest('令牌名称长度须为 1–64 个字符');
  }
  return trimmed;
}

export async function createMcpToken(input: CreateMcpTokenInput): Promise<IssuedMcpToken> {
  if (!Number.isInteger(input.qpsLimit) || input.qpsLimit < 1) {
    throw AppError.badRequest('qpsLimit 须为正整数');
  }
  if (!Number.isInteger(input.dailyLimit) || input.dailyLimit < 1) {
    throw AppError.badRequest('dailyLimit 须为正整数');
  }
  const secret = generateTokenSecret();
  const row = await tokenRepo.insertMcpToken({
    name: normalizeName(input.name),
    tokenHash: secret.hash,
    tokenPrefix: secret.prefix,
    scope: input.scope,
    allowedToolsJson: input.allowedTools === null ? null : [...input.allowedTools],
    qpsLimit: input.qpsLimit,
    dailyLimit: input.dailyLimit,
    expiresAt: input.expiresAt,
  });
  return { token: toTokenInfo(row), plaintext: secret.plaintext };
}

export async function listMcpTokens(): Promise<McpTokenInfo[]> {
  const rows = await tokenRepo.listMcpTokens();
  return rows.map(toTokenInfo);
}

export async function rotateMcpToken(id: number): Promise<IssuedMcpToken | null> {
  const secret = generateTokenSecret();
  const row = await tokenRepo.rotateMcpTokenSecret(id, secret.hash, secret.prefix);
  return row ? { token: toTokenInfo(row), plaintext: secret.plaintext } : null;
}

export async function revokeMcpToken(id: number): Promise<McpTokenInfo | null> {
  const row = await tokenRepo.revokeMcpToken(id);
  return row ? toTokenInfo(row) : null;
}

export interface McpTokenAuthContext {
  readonly tokenId: number;
  readonly tokenName: string;
  readonly scope: McpScope;
  readonly allowedTools: readonly McpToolName[] | null;
  readonly qpsLimit: number;
  readonly dailyLimit: number;
}

/** 每 5 分钟至多回写一次 last_used_at：Redis SET NX 节流，Redis 故障时退化为直接写库 */
async function touchLastUsed(tokenId: number): Promise<void> {
  try {
    const redis = await getReadyRedis();
    const setResult = await redis.set(
      `${env.REDIS_KEY_PREFIX}mcp:touched:${tokenId}`,
      '1',
      'EX',
      300,
      'NX',
    );
    if (setResult !== 'OK') return;
  } catch (error) {
    logger.warn({ err: error, tokenId }, 'MCP last_used_at 节流 Redis 不可用，直接回写数据库');
  }
  try {
    await tokenRepo.touchMcpTokenUsed(tokenId);
  } catch (error) {
    logger.warn({ err: error, tokenId }, 'MCP last_used_at 回写失败');
  }
}

/**
 * 恒定时间审美：仅格式合法的 Bearer 明文才查库，按 SHA-256 取行后再 timingSafeEqual 比对哈希；
 * 缺失 / 格式错误 / 已吊销 / 已过期 / 不匹配统一返回 null，由闸门层统一回 401「令牌无效。」。
 */
export async function authenticateMcpToken(plaintext: string): Promise<McpTokenAuthContext | null> {
  if (!MCP_TOKEN_PATTERN.test(plaintext)) return null;
  const hash = sha256Hex(plaintext);
  const row = await tokenRepo.findMcpTokenByHash(hash);
  if (!row) return null;

  const expected = Buffer.from(row.tokenHash, 'hex');
  const actual = Buffer.from(hash, 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }
  if (row.status !== 'active') return null;
  if (row.expiresAt !== null && row.expiresAt.getTime() <= Date.now()) return null;

  await touchLastUsed(row.id);

  return {
    tokenId: row.id,
    tokenName: row.name,
    scope: row.scope,
    allowedTools: parseAllowedTools(row.allowedToolsJson),
    qpsLimit: row.qpsLimit,
    dailyLimit: row.dailyLimit,
  };
}
