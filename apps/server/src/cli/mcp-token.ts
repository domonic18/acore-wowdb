import { pathToFileURL } from 'node:url';

import {
  POSITIVE_ID_PATTERN,
  mcpScopeSchema,
  mcpToolNameSchema,
  type McpScope,
  type McpTokenInfo,
  type McpToolName,
} from '@acore-wowdb/shared';

import { closeDb } from '../db/kysely.js';
import { AppError } from '../errors/app-error.js';
import {
  cleanupExpiredAudit,
  DEFAULT_AUDIT_RETENTION_DAYS,
  summarizeTokenUsage,
  summarizeToolUsage,
  type TokenUsageSummary,
  type ToolUsageSummary,
} from '../services/mcp-audit.service.js';
import * as mcpTokenService from '../services/mcp-token.service.js';

const DEFAULT_QPS_LIMIT = 10;
const DEFAULT_DAILY_LIMIT = 2000;
const DEFAULT_STATS_DAYS = 7;

const VALUE_FLAGS = new Set([
  'name',
  'scope',
  'allowed-tools',
  'qps',
  'daily',
  'expires-days',
  'days',
  'token-id',
]);
const BOOLEAN_FLAGS = new Set(['json', 'help', 'h']);

export interface ParsedArgv {
  readonly command: string;
  readonly positionals: readonly string[];
  readonly values: Readonly<Record<string, string>>;
  readonly json: boolean;
  readonly help: boolean;
}

export function parseArgv(argv: readonly string[]): ParsedArgv {
  // pnpm / make 转发参数时常带一个前导 `--`，直接忽略以兼容两种调用形式
  const args = argv[0] === '--' ? argv.slice(1) : argv;
  const positionals: string[] = [];
  const values: Record<string, string> = {};
  let json = false;
  let help = false;

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (token === undefined) continue;
    if (!token.startsWith('-') || token === '-') {
      positionals.push(token);
      continue;
    }
    const normalized = token.startsWith('--') ? token.slice(2) : token.slice(1);
    const eqIndex = normalized.indexOf('=');
    const key = eqIndex >= 0 ? normalized.slice(0, eqIndex) : normalized;
    const inlineValue = eqIndex >= 0 ? normalized.slice(eqIndex + 1) : undefined;

    if (BOOLEAN_FLAGS.has(key)) {
      if (key === 'json') json = true;
      else help = true;
      continue;
    }
    if (!VALUE_FLAGS.has(key)) {
      throw AppError.badRequest(`未知参数：${token}`);
    }
    const value = inlineValue ?? args[i + 1];
    if (value === undefined || (inlineValue === undefined && value.startsWith('--'))) {
      throw AppError.badRequest(`参数 --${key} 缺少取值`);
    }
    if (inlineValue === undefined) i += 1;
    values[key] = value;
  }

  const [command = '', ...rest] = positionals;
  return { command, positionals: rest, values, json, help };
}

function parsePositiveInt(raw: string | undefined, label: string): number | undefined {
  if (raw === undefined) return undefined;
  if (!POSITIVE_ID_PATTERN.test(raw)) {
    throw AppError.badRequest(`${label} 必须为正整数`);
  }
  return Number(raw);
}

function parseAllowedTools(raw: string | undefined): McpToolName[] | null {
  if (raw === undefined) return null;
  const names = raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (names.length === 0) {
    throw AppError.badRequest('allowed-tools 不能为空列表');
  }
  return names.map((name) => {
    const parsed = mcpToolNameSchema.safeParse(name);
    if (!parsed.success) {
      throw AppError.badRequest(`未知工具名：${name}`);
    }
    return parsed.data;
  });
}

function parseScope(raw: string | undefined): McpScope {
  const parsed = mcpScopeSchema.safeParse(raw ?? 'read_public');
  if (!parsed.success) {
    throw AppError.badRequest('scope 仅支持 read_public / read_full');
  }
  return parsed.data;
}

function formatTokenInfo(token: McpTokenInfo): string[] {
  const allowed = token.allowedTools === null ? '全部（按作用域）' : token.allowedTools.join(', ');
  return [
    `  ID: ${token.id}`,
    `  名称: ${token.name}`,
    `  状态: ${token.status}`,
    `  作用域: ${token.scope}`,
    `  允许工具: ${allowed}`,
    `  QPS 上限: ${token.qpsLimit}`,
    `  日配额: ${token.dailyLimit}`,
    `  有效期至: ${token.expiresAt ?? '永不过期'}`,
    `  令牌前缀: ${token.tokenPrefix}`,
    `  最近使用: ${token.lastUsedAt ?? '从未使用'}`,
    `  创建时间: ${token.createdAt}`,
  ];
}

function printTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...rows.map((row) => (row[index] ?? '').length)),
  );
  const pad = (value: string, width: number) => value.padEnd(width, ' ');
  const lines = [
    headers.map((header, index) => pad(header, widths[index] ?? header.length)).join('  '),
    widths.map((width) => '-'.repeat(width)).join('  '),
    ...rows.map((row) =>
      row.map((cell, index) => pad(cell, widths[index] ?? cell.length)).join('  '),
    ),
  ];
  return lines.join('\n');
}

function formatUsageRows(tokens: readonly TokenUsageSummary[]): string {
  if (tokens.length === 0) return '（暂无调用记录）';
  return printTable(
    ['令牌ID', '名称', '总调用', '成功', '失败', '平均耗时(ms)', '最近调用'],
    tokens.map((row) => [
      row.tokenId === null ? '-' : String(row.tokenId),
      row.tokenName || '-',
      String(row.totalCalls),
      String(row.okCalls),
      String(row.errorCalls),
      row.avgDurationMs === null ? '-' : String(row.avgDurationMs),
      row.lastCalledAt ?? '-',
    ]),
  );
}

function formatToolRows(tools: readonly ToolUsageSummary[]): string {
  if (tools.length === 0) return '（暂无工具调用记录）';
  return printTable(
    ['工具名', '总调用', '成功', '失败', '平均耗时(ms)', '最近调用'],
    tools.map((row) => [
      row.toolName,
      String(row.totalCalls),
      String(row.okCalls),
      String(row.errorCalls),
      row.avgDurationMs === null ? '-' : String(row.avgDurationMs),
      row.lastCalledAt ?? '-',
    ]),
  );
}

function usageText(): string {
  return `用法：mcp-token <命令> [参数]

命令：
  create --name <名称> [--scope read_public|read_full] [--allowed-tools a,b]
         [--qps 10] [--daily 2000] [--expires-days 30]
                                        创建令牌（明文仅本次输出）
  list                                  列出全部令牌（不含明文与哈希）
  rotate <id>                           轮换令牌密钥并恢复 active
  revoke <id>                           吊销令牌
  stats [--days 7] [--token-id <id>]    查看调用统计（含按工具明细）
  cleanup [--days 90]                   清理过期审计记录（默认保留 90 天）

通用参数：
  --json                                以 JSON 输出，便于脚本消费
  -h, --help                            显示本帮助
`;
}

export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

function writeJson(io: CliIo, payload: unknown): void {
  io.stdout(`${JSON.stringify(payload, null, 2)}\n`);
}

function classifyError(error: unknown): string {
  if (error instanceof AppError) return `${error.code}: ${error.message}`;
  if (error instanceof Error) return error.message;
  return String(error);
}

function requireId(parsed: ParsedArgv): number {
  const raw = parsed.positionals[0] ?? parsed.values['token-id'];
  const id = parsePositiveInt(raw, '令牌 ID');
  if (id === undefined) {
    throw AppError.badRequest('缺少令牌 ID');
  }
  return id;
}

async function executeCommand(parsed: ParsedArgv, io: CliIo): Promise<number> {
  switch (parsed.command) {
    case 'create': {
      const name = parsed.values.name;
      if (name === undefined || name.trim().length === 0) {
        throw AppError.badRequest('create 需要 --name <名称>');
      }
      const scope = parseScope(parsed.values.scope);
      const allowedTools = parseAllowedTools(parsed.values['allowed-tools']);
      const qpsLimit = parsePositiveInt(parsed.values.qps, 'qps') ?? DEFAULT_QPS_LIMIT;
      const dailyLimit = parsePositiveInt(parsed.values.daily, 'daily') ?? DEFAULT_DAILY_LIMIT;
      const expiresDays = parsePositiveInt(parsed.values['expires-days'], 'expires-days');
      const expiresAt =
        expiresDays === undefined ? null : new Date(Date.now() + expiresDays * 24 * 60 * 60 * 1000);
      const issued = await mcpTokenService.createMcpToken({
        name,
        scope,
        allowedTools,
        qpsLimit,
        dailyLimit,
        expiresAt,
      });
      if (parsed.json) {
        writeJson(io, issued);
      } else {
        io.stdout(
          [
            '已创建 MCP 令牌',
            ...formatTokenInfo(issued.token),
            '',
            '明文令牌（仅本次显示，请立即保存）：',
            issued.plaintext,
            '',
            '请求头：Authorization: Bearer <明文令牌>',
            '',
          ].join('\n'),
        );
      }
      return 0;
    }
    case 'list': {
      const tokens = await mcpTokenService.listMcpTokens();
      if (parsed.json) {
        writeJson(io, tokens);
      } else if (tokens.length === 0) {
        io.stdout('（暂无 MCP 令牌）\n');
      } else {
        io.stdout(
          `${printTable(
            ['ID', '名称', '前缀', '状态', '作用域', 'QPS', '日配额', '有效期至', '最近使用'],
            tokens.map((token) => [
              String(token.id),
              token.name,
              token.tokenPrefix,
              token.status,
              token.scope,
              String(token.qpsLimit),
              String(token.dailyLimit),
              token.expiresAt ?? '-',
              token.lastUsedAt ?? '-',
            ]),
          )}\n`,
        );
      }
      return 0;
    }
    case 'rotate': {
      const id = requireId(parsed);
      const issued = await mcpTokenService.rotateMcpToken(id);
      if (!issued) {
        throw AppError.notFound(`未找到令牌 id=${id}`);
      }
      if (parsed.json) {
        writeJson(io, issued);
      } else {
        io.stdout(
          [
            '已轮换 MCP 令牌',
            ...formatTokenInfo(issued.token),
            '',
            '新明文令牌（仅本次显示，请立即保存）：',
            issued.plaintext,
            '',
          ].join('\n'),
        );
      }
      return 0;
    }
    case 'revoke': {
      const id = requireId(parsed);
      const token = await mcpTokenService.revokeMcpToken(id);
      if (!token) {
        throw AppError.notFound(`未找到令牌 id=${id}`);
      }
      if (parsed.json) {
        writeJson(io, token);
      } else {
        io.stdout(`已吊销 MCP 令牌\n${formatTokenInfo(token).join('\n')}\n`);
      }
      return 0;
    }
    case 'stats': {
      const days = parsePositiveInt(parsed.values.days, 'days') ?? DEFAULT_STATS_DAYS;
      const tokenId = parsePositiveInt(parsed.values['token-id'], 'token-id');
      const tokens = await summarizeTokenUsage(days);
      const filteredTokens =
        tokenId === undefined ? tokens : tokens.filter((row) => row.tokenId === tokenId);
      const tools = tokenId === undefined ? undefined : await summarizeToolUsage(tokenId, days);
      if (parsed.json) {
        writeJson(io, {
          days,
          ...(tokenId === undefined ? {} : { tokenId }),
          tokens: filteredTokens,
          ...(tools === undefined ? {} : { tools }),
        });
      } else {
        io.stdout(`最近 ${days} 天令牌调用统计\n${formatUsageRows(filteredTokens)}\n`);
        if (tools !== undefined) {
          io.stdout(`令牌 id=${tokenId} 按工具统计\n${formatToolRows(tools)}\n`);
        }
      }
      return 0;
    }
    case 'cleanup': {
      const days = parsePositiveInt(parsed.values.days, 'days') ?? DEFAULT_AUDIT_RETENTION_DAYS;
      const deleted = await cleanupExpiredAudit(days);
      if (parsed.json) {
        writeJson(io, { days, deleted });
      } else {
        io.stdout(`已清理 ${days} 天前的 MCP 审计记录，共删除 ${deleted} 行\n`);
      }
      return 0;
    }
    default:
      throw AppError.badRequest(`未知命令：${parsed.command}`);
  }
}

export async function runMcpTokenCli(argv: readonly string[], io: CliIo): Promise<number> {
  try {
    const parsed = parseArgv(argv);
    if (parsed.help || parsed.command === '' || parsed.command === 'help') {
      io.stdout(usageText());
      return 0;
    }
    return await executeCommand(parsed, io);
  } catch (error) {
    io.stderr(`错误：${classifyError(error)}\n`);
    return 1;
  }
}

async function main(): Promise<void> {
  const code = await runMcpTokenCli(process.argv.slice(2), {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  });
  process.exitCode = code;
}

const entryPath = process.argv[1];
if (entryPath !== undefined && import.meta.url === pathToFileURL(entryPath).href) {
  void main()
    .catch((error: unknown) => {
      process.stderr.write(`错误：${classifyError(error)}\n`);
      process.exitCode = 1;
    })
    .finally(() => closeDb().catch(() => undefined));
}
