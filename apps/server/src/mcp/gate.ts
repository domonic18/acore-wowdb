import type { Request, Response } from 'express';

import { AppError } from '../errors/app-error.js';
import { createIpRateLimiter } from '../middleware/rate-limit.js';
import { consumeTokenQuota } from '../services/mcp-quota.service.js';
import { authenticateMcpToken, type McpTokenAuthContext } from '../services/mcp-token.service.js';
import { peekSystemConfig } from '../services/system-config.service.js';
import type { AnyMcpToolDefinition } from './context.js';
import { MCP_TOOL_BY_NAME } from './tools.js';

// 快照由先于 MCP 路由挂载的 trafficTracker 每请求预热；未预热时 peek 回落环境变量
const mcpIpLimiter = createIpRateLimiter({ domain: 'mcp', rpm: () => peekSystemConfig().mcpIpRpm });
const BEARER_RE = /^Bearer\s+(\S+)$/i;
const CLIENT_IP_MAX = 45;

export interface McpCallContext {
  readonly token: McpTokenAuthContext;
  readonly clientIp: string;
}

export interface McpGateResult extends McpCallContext {
  /** 已通过闸门 ① 的 JSON-RPC 2.0 请求对象，透传给 StreamableHTTPTransport */
  readonly body: Record<string, unknown>;
  readonly toolDefinition: AnyMcpToolDefinition | null;
}

export function resolveClientIp(req: Request): string {
  const raw = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  return raw.slice(0, CLIENT_IP_MAX);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function formatIssues(issues: readonly { path: readonly PropertyKey[]; message: string }[]) {
  return issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message,
  }));
}

function parseJsonRpcBody(req: Request): Record<string, unknown> {
  if (!req.is('application/json')) {
    throw AppError.badRequest('仅接受 application/json 请求');
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw AppError.invalidJson('请求体为空');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(req.body.toString('utf8'));
  } catch {
    throw AppError.invalidJson();
  }
  if (!isPlainObject(parsed)) {
    throw AppError.badRequest('JSON-RPC 请求必须是单个对象');
  }
  if (parsed.jsonrpc !== '2.0' || typeof parsed.method !== 'string' || parsed.method.length === 0) {
    throw AppError.badRequest('非法 JSON-RPC 2.0 请求');
  }
  if (
    parsed.id !== undefined &&
    parsed.id !== null &&
    typeof parsed.id !== 'string' &&
    typeof parsed.id !== 'number'
  ) {
    throw AppError.badRequest('JSON-RPC id 必须为字符串、数字或 null');
  }
  return parsed;
}

async function runIpRateLimit(req: Request, res: Response): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    void mcpIpLimiter(req, res, (error?: unknown) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

async function authenticateRequest(req: Request): Promise<McpTokenAuthContext> {
  const header = req.headers.authorization;
  const match = typeof header === 'string' ? BEARER_RE.exec(header.trim()) : null;
  const plaintext = match?.[1];
  const token = plaintext ? await authenticateMcpToken(plaintext) : null;
  if (!token) {
    throw AppError.unauthorized('令牌无效。');
  }
  return token;
}

function validateToolCall(
  body: Record<string, unknown>,
  token: McpTokenAuthContext,
): AnyMcpToolDefinition {
  const params = body.params;
  if (!isPlainObject(params)) {
    throw AppError.invalidParams('tools/call 缺少 params');
  }
  const toolName = params.name;
  if (typeof toolName !== 'string' || toolName.length === 0) {
    throw AppError.invalidParams('tools/call 缺少工具名 name');
  }
  const definition = MCP_TOOL_BY_NAME.get(toolName);
  if (!definition) {
    throw AppError.forbidden(`未知或未授权的工具：${toolName}`);
  }
  if (token.allowedTools !== null && !token.allowedTools.includes(definition.name)) {
    throw AppError.forbidden(`令牌无权调用工具：${definition.name}`);
  }
  if (definition.scope === 'read_full' && token.scope !== 'read_full') {
    throw AppError.forbidden(`工具 ${definition.name} 需要 read_full 作用域`);
  }
  const rawArgs = params.arguments;
  if (rawArgs !== undefined && !isPlainObject(rawArgs)) {
    throw AppError.invalidParams('工具 arguments 必须为对象');
  }
  const parsed = definition.inputSchema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    throw AppError.invalidParams(
      `工具参数不合法：${definition.name}`,
      formatIssues(parsed.error.issues),
    );
  }
  if (
    definition.name === 'search_database' &&
    (parsed.data as { includeHidden?: boolean }).includeHidden === true &&
    token.scope !== 'read_full'
  ) {
    throw AppError.forbidden('includeHidden 参数需要 read_full 作用域');
  }
  definition.preCheck?.(parsed.data);
  return definition;
}

/**
 * 五重安全闸门（顺序固定：先便宜后昂贵、先鉴权后计费）：
 * ① 体大小与 JSON 合法性 → ② IP 兜底限速（fail-open） → ③ Bearer 恒定时间鉴权 →
 * ④ 工具白名单 / scope / 入参预校验（仅 tools/call） → ⑤ 令牌 QPS 与日配额（fail-closed，仅 tools/call）。
 */
export async function runMcpGates(req: Request, res: Response): Promise<McpGateResult> {
  const body = parseJsonRpcBody(req);
  await runIpRateLimit(req, res);
  const token = await authenticateRequest(req);
  const clientIp = resolveClientIp(req);

  let toolDefinition: AnyMcpToolDefinition | null = null;
  if (body.method === 'tools/call') {
    toolDefinition = validateToolCall(body, token);
    await consumeTokenQuota({
      tokenId: token.tokenId,
      qpsLimit: token.qpsLimit,
      dailyLimit: token.dailyLimit,
    });
  }

  return { body, token, clientIp, toolDefinition };
}
