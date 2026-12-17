import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { Request, Response } from 'express';
import { ZodError } from 'zod';

import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';
import { logger } from '../middleware/logger.js';
import { summarizeArgs, writeMcpAudit } from '../services/mcp-audit.service.js';
import type { AnyMcpToolDefinition, McpToolContext } from './context.js';
import { runMcpGates, type McpGateResult } from './gate.js';
import { MCP_TOOL_DEFINITIONS } from './tools.js';

function formatIssues(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  return issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
}

function normalizeToolError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    return AppError.invalidParams('工具参数不合法', formatIssues(error.issues));
  }
  logger.error({ err: error }, 'MCP 工具执行失败');
  return new AppError('INTERNAL', 500, '服务内部错误');
}

async function executeToolDefinition(
  definition: AnyMcpToolDefinition,
  rawArgs: unknown,
  gate: McpGateResult,
): Promise<CallToolResult> {
  const startedAt = Date.now();
  const argsSummary = summarizeArgs(rawArgs);
  const toolContext: McpToolContext = {
    tokenId: gate.token.tokenId,
    tokenName: gate.token.tokenName,
    scope: gate.token.scope,
    clientIp: gate.clientIp,
  };

  try {
    const input = definition.inputSchema.parse(rawArgs ?? {});
    const result = await definition.execute(input, toolContext);
    await writeMcpAudit({
      tokenId: gate.token.tokenId,
      tokenName: gate.token.tokenName,
      toolName: definition.name,
      argsSummary,
      isOk: true,
      errorCode: null,
      resultCount: result.resultCount,
      durationMs: Math.max(0, Date.now() - startedAt),
      clientIp: gate.clientIp,
    });
    return { content: [{ type: 'text', text: JSON.stringify(result.output) }] };
  } catch (error) {
    const appError = normalizeToolError(error);
    await writeMcpAudit({
      tokenId: gate.token.tokenId,
      tokenName: gate.token.tokenName,
      toolName: definition.name,
      argsSummary,
      isOk: false,
      errorCode: appError.code,
      resultCount: null,
      durationMs: Math.max(0, Date.now() - startedAt),
      clientIp: gate.clientIp,
    });
    return {
      content: [{ type: 'text', text: `${appError.code}: ${appError.message}` }],
      isError: true,
    };
  }
}

function isToolVisibleToToken(definition: AnyMcpToolDefinition, gate: McpGateResult): boolean {
  if (gate.token.allowedTools !== null && !gate.token.allowedTools.includes(definition.name)) {
    return false;
  }
  if (definition.scope === 'read_full' && gate.token.scope !== 'read_full') {
    return false;
  }
  return true;
}

/**
 * 无状态 Streamable HTTP 入口：每个请求独立创建 McpServer + Transport，
 * 会话永不落盘，适配 SCF 冻结/扩容语义。响应强制 Cache-Control: no-store。
 */
export async function handleMcpRequest(req: Request, res: Response): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  const gate = await runMcpGates(req, res);

  const server = new McpServer({ name: 'acore-wowdb', version: env.APP_VERSION });
  for (const definition of MCP_TOOL_DEFINITIONS) {
    if (!isToolVisibleToToken(definition, gate)) continue;
    server.registerTool(
      definition.name,
      {
        title: definition.title,
        description: definition.description,
        inputSchema: definition.inputSchema,
      },
      async (args: unknown) => executeToolDefinition(definition, args, gate),
    );
  }

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });

  await server.connect(transport);
  await transport.handleRequest(req, res, gate.body);
}
