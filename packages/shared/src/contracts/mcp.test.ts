import { describe, expect, it } from 'vitest';

import {
  MCP_LOOT_DIFFICULTIES,
  MCP_SEARCH_TYPES,
  MCP_TOOL_NAMES,
  mcpAuditRecordSchema,
  mcpLootDifficultySchema,
  mcpLootTypeSchema,
  mcpScopeSchema,
  mcpSearchTypeSchema,
  mcpTokenFormatSchema,
  mcpTokenInfoSchema,
  mcpToolNameSchema,
} from './mcp.js';

describe('MCP 常量与枚举', () => {
  it('当检查工具清单时应恰好包含 18 个唯一只读工具', () => {
    expect(MCP_TOOL_NAMES).toHaveLength(18);
    expect(new Set(MCP_TOOL_NAMES).size).toBe(18);
  });

  it('当检查搜索类型子集时应恰好 10 类且不含 title / currency / event / skill', () => {
    expect(MCP_SEARCH_TYPES).toHaveLength(10);
    expect(MCP_SEARCH_TYPES).not.toContain('title');
    expect(MCP_SEARCH_TYPES).not.toContain('currency');
    expect(MCP_SEARCH_TYPES).not.toContain('event');
    expect(MCP_SEARCH_TYPES).not.toContain('skill');
  });

  it.each([
    ['read_public', true],
    ['read_full', true],
    ['admin', false],
  ])('当 scope 为 %s 时应解析为 %s', (input, ok) => {
    expect(mcpScopeSchema.safeParse(input).success).toBe(ok);
  });

  it('当工具名不在清单内时应拒绝', () => {
    expect(mcpToolNameSchema.safeParse('get_item').success).toBe(true);
    expect(mcpToolNameSchema.safeParse('execute_sql').success).toBe(false);
  });

  it('当搜索类型不在子集内时应拒绝', () => {
    expect(mcpSearchTypeSchema.safeParse('mount').success).toBe(true);
    expect(mcpSearchTypeSchema.safeParse('title').success).toBe(false);
  });
});

describe('mcpTokenFormatSchema', () => {
  it('当前缀 + 32 位 base64url 字符时应通过', () => {
    expect(mcpTokenFormatSchema.parse('acwdb_mcp_'.padEnd(42, 'a'))).toHaveLength(42);
  });

  it.each([
    ['缺少前缀', 'x'.repeat(42)],
    ['长度不足', 'acwdb_mcp_short'],
    ['含非法字符', `${'acwdb_mcp_'}${'a'.repeat(31)}+`],
  ])('当令牌%s时应拒绝', (_case, input) => {
    expect(mcpTokenFormatSchema.safeParse(input).success).toBe(false);
  });
});

describe('mcpTokenInfoSchema', () => {
  const base = {
    id: 1,
    name: 'ops',
    tokenPrefix: 'acwdb_mcp_ab12••••xy90',
    status: 'active',
    scope: 'read_full',
    allowedTools: null,
    qpsLimit: 10,
    dailyLimit: 2000,
    expiresAt: null,
    lastUsedAt: null,
    createdAt: '2026-12-17T00:00:00.000Z',
  };

  it('当元数据完整时应解析成功', () => {
    expect(mcpTokenInfoSchema.parse(base).scope).toBe('read_full');
  });

  it('当 allowedTools 含未知工具名时应拒绝', () => {
    expect(mcpTokenInfoSchema.safeParse({ ...base, allowedTools: ['execute_sql'] }).success).toBe(
      false,
    );
  });

  it('当 id 非正整数时应拒绝', () => {
    expect(mcpTokenInfoSchema.safeParse({ ...base, id: 0 }).success).toBe(false);
  });
});

describe('mcpAuditRecordSchema', () => {
  const base = {
    tokenId: 1,
    tokenName: 'ops',
    toolName: 'get_item',
    argsSummary: 'id=49623',
    isOk: true,
    errorCode: null,
    resultCount: 1,
    durationMs: 12,
    clientIp: '127.0.0.1',
  };

  it('当审计行字段齐全时应解析成功', () => {
    expect(mcpAuditRecordSchema.parse(base).isOk).toBe(true);
  });

  it('当 argsSummary 超过 255 字符时应拒绝', () => {
    expect(mcpAuditRecordSchema.safeParse({ ...base, argsSummary: 'a'.repeat(256) }).success).toBe(
      false,
    );
  });
});

describe('掉落类型与难度枚举', () => {
  it('当检查掉落类型时应覆盖 11 类来源', () => {
    expect(mcpLootTypeSchema.options).toHaveLength(11);
    expect(mcpLootTypeSchema.safeParse('creature').success).toBe(true);
    expect(mcpLootTypeSchema.safeParse('unknown').success).toBe(false);
  });

  it('当检查难度标签时应覆盖 6 档团队 / 地下城难度', () => {
    expect(MCP_LOOT_DIFFICULTIES).toHaveLength(6);
    expect(mcpLootDifficultySchema.safeParse('25H').success).toBe(true);
    expect(mcpLootDifficultySchema.safeParse('25').success).toBe(false);
  });
});
