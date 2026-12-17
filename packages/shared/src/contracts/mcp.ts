import { z } from 'zod';

import { LOOT_TYPES } from '../constants/game.js';
import { MOUNT_SOURCE_TYPES, MOUNT_TYPES } from '../constants/spell.js';

/** 令牌明文格式：前缀 + 24 字节 base64url（32 字符），数据库只存 SHA-256 哈希与掩码串 */
export const MCP_TOKEN_PREFIX = 'acwdb_mcp_';
export const MCP_TOKEN_PATTERN = /^acwdb_mcp_[A-Za-z0-9_-]{32}$/;

export const MCP_SCOPES = ['read_public', 'read_full'] as const;
export const MCP_TOKEN_STATUSES = ['active', 'revoked'] as const;

export const MCP_TOOL_NAMES = [
  'search_database',
  'get_item',
  'list_items',
  'get_item_sources',
  'get_item_set',
  'list_recipes',
  'get_quest',
  'list_quests',
  'list_mounts',
  'get_mount',
  'get_npc',
  'list_npcs',
  'get_zone',
  'get_loot_table',
  'get_spell',
  'get_object',
  'get_achievement',
  'get_sync_status',
] as const;

/** search_database 支持的实体类型子集（10 类；不含 title / currency / event / skill） */
export const MCP_SEARCH_TYPES = [
  'item',
  'npc',
  'quest',
  'spell',
  'object',
  'achievement',
  'zone',
  'faction',
  'item_set',
  'mount',
] as const;

export const MCP_LIMITS = {
  searchDefault: 15,
  searchMax: 30,
  sourcePerKindMax: 30,
  lootPageDefault: 30,
  lootPageMax: 100,
} as const;

export const MCP_LOOT_DIFFICULTIES = ['5N', '5H', '10N', '25N', '10H', '25H'] as const;
export type McpLootDifficulty = (typeof MCP_LOOT_DIFFICULTIES)[number];

export const mcpLootTypeSchema = z.enum(LOOT_TYPES);
export type McpLootType = z.infer<typeof mcpLootTypeSchema>;
export const mcpLootDifficultySchema = z.enum(MCP_LOOT_DIFFICULTIES);
export const mcpMountTypeSchema = z.enum(MOUNT_TYPES);
export const mcpMountSourceTypeSchema = z.enum(MOUNT_SOURCE_TYPES);

export const mcpScopeSchema = z.enum(MCP_SCOPES);
export type McpScope = z.infer<typeof mcpScopeSchema>;

export const mcpTokenStatusSchema = z.enum(MCP_TOKEN_STATUSES);
export type McpTokenStatus = z.infer<typeof mcpTokenStatusSchema>;

export const mcpTokenFormatSchema = z.string().regex(MCP_TOKEN_PATTERN);
export const mcpToolNameSchema = z.enum(MCP_TOOL_NAMES);
export type McpToolName = z.infer<typeof mcpToolNameSchema>;

export const mcpSearchTypeSchema = z.enum(MCP_SEARCH_TYPES);
export type McpSearchType = z.infer<typeof mcpSearchTypeSchema>;

/** CLI 输出的令牌元数据（绝不含明文与哈希） */
export const mcpTokenInfoSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  tokenPrefix: z.string().min(1),
  status: mcpTokenStatusSchema,
  scope: mcpScopeSchema,
  allowedTools: z.array(mcpToolNameSchema).nullable(),
  qpsLimit: z.number().int().positive(),
  dailyLimit: z.number().int().positive(),
  expiresAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type McpTokenInfo = z.infer<typeof mcpTokenInfoSchema>;

/** 审计写入行（wowdb_sys_mcp_audit；args_summary 仓储层截断到 255 并脱敏） */
export const mcpAuditRecordSchema = z.object({
  tokenId: z.number().int().positive().nullable(),
  tokenName: z.string().max(64),
  toolName: z.string().min(1).max(64),
  argsSummary: z.string().max(255),
  isOk: z.boolean(),
  errorCode: z.string().max(32).nullable(),
  resultCount: z.number().int().min(0).nullable(),
  durationMs: z.number().int().min(0),
  clientIp: z.string().max(45),
});
export type McpAuditRecord = z.infer<typeof mcpAuditRecordSchema>;
