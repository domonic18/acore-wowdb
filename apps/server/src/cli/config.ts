import { userInfo } from 'node:os';
import { pathToFileURL } from 'node:url';

import { closeDb } from '../db/kysely.js';
import { AppError } from '../errors/app-error.js';
import {
  generateTrafficExportToken,
  listSystemConfigEntries,
  setSystemConfigValue,
  setTrafficExportToken,
  unsetSystemConfigValue,
  type SystemConfigEntry,
} from '../services/system-config.service.js';

const VALUE_FLAGS = new Set(['by']);
const BOOLEAN_FLAGS = new Set(['json', 'help', 'h', 'generate']);

export interface ParsedArgv {
  readonly command: string;
  readonly positionals: readonly string[];
  readonly values: Readonly<Record<string, string>>;
  readonly json: boolean;
  readonly help: boolean;
  readonly generate: boolean;
}

export function parseArgv(argv: readonly string[]): ParsedArgv {
  // pnpm / make 转发参数时常带一个前导 `--`，直接忽略以兼容两种调用形式
  const args = argv[0] === '--' ? argv.slice(1) : argv;
  const positionals: string[] = [];
  const values: Record<string, string> = {};
  let json = false;
  let help = false;
  let generate = false;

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
      else if (key === 'generate') generate = true;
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
  return { command, positionals: rest, values, json, help, generate };
}

function defaultOperator(): string {
  try {
    return userInfo().username;
  } catch {
    return 'unknown';
  }
}

function printTable(headers: readonly string[], rows: readonly (readonly string[])[]): string {
  const widths = headers.map((header, index) =>
    Math.max(header.length, ...rows.map((row) => (row[index] ?? '').length)),
  );
  const pad = (value: string, width: number) => value.padEnd(width, ' ');
  return [
    headers.map((header, index) => pad(header, widths[index] ?? header.length)).join('  '),
    widths.map((width) => '-'.repeat(width)).join('  '),
    ...rows.map((row) =>
      row.map((cell, index) => pad(cell, widths[index] ?? cell.length)).join('  '),
    ),
  ].join('\n');
}

function formatEntries(entries: readonly SystemConfigEntry[]): string {
  return printTable(
    ['配置项', '当前值', '来源', '操作人', '更新时间'],
    entries.map((entry) => [
      entry.key,
      entry.value === '' ? '-' : entry.value,
      entry.source,
      entry.updatedBy ?? '-',
      entry.updatedAt ?? '-',
    ]),
  );
}

function usageText(): string {
  return `用法：config <命令> [参数]

命令：
  list                                      列出全部运行期配置（DB 优先，未录入的行显示环境变量 / 默认值）
  set <key> <value> [--by <操作人>]         写入 / 更新配置（非密钥项；改库后服务端 ≤30s 热生效）
  unset <key> [--by <操作人>]               删除配置行，回落环境变量 / 默认值
  set-traffic-token [--generate] [--by <操作人>]
                                            写入流量导出令牌：明文从 stdin 读入，库中只存 SHA-256 哈希；
                                            --generate 生成随机令牌并仅在本次输出明文

配置项：
  public_base_url            对外访问根 URL（Tooltip / MCP 返回链接）
  cors_allowed_origins       允许跨域的 Origin 列表（逗号分隔，空 = 不放开）
  mcp_ip_rpm                 MCP 分域 IP 限流（每分钟请求数）
  mcp_audit_timeout_ms       MCP 审计写库超时（毫秒）
  traffic_track_enabled      流量统计采集开关（true / false）
  traffic_export_token_hash  流量导出令牌哈希（密钥，只能经 set-traffic-token 写入）

通用参数：
  --json                                    以 JSON 输出，便于脚本消费
  -h, --help                                显示本帮助
`;
}

export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly readStdin: () => Promise<string>;
}

function writeJson(io: CliIo, payload: unknown): void {
  io.stdout(`${JSON.stringify(payload, null, 2)}\n`);
}

function classifyError(error: unknown): string {
  if (error instanceof AppError) return `${error.code}: ${error.message}`;
  if (error instanceof Error) return error.message;
  return String(error);
}

async function executeCommand(parsed: ParsedArgv, io: CliIo): Promise<number> {
  const updatedBy = parsed.values.by?.trim() || defaultOperator();
  switch (parsed.command) {
    case 'list': {
      const entries = await listSystemConfigEntries();
      if (parsed.json) {
        writeJson(io, entries);
      } else {
        io.stdout(`${formatEntries(entries)}\n`);
      }
      return 0;
    }
    case 'set': {
      const [key, value] = parsed.positionals;
      if (key === undefined || value === undefined) {
        throw AppError.badRequest('set 需要 <key> <value>');
      }
      const entry = await setSystemConfigValue(key, value, updatedBy);
      if (parsed.json) {
        writeJson(io, entry);
      } else {
        io.stdout(`已写入 ${entry.key} = ${entry.value}（${entry.updatedBy}）\n`);
      }
      return 0;
    }
    case 'unset': {
      const [key] = parsed.positionals;
      if (key === undefined) {
        throw AppError.badRequest('unset 需要 <key>');
      }
      const deleted = await unsetSystemConfigValue(key);
      if (parsed.json) {
        writeJson(io, { key, deleted });
      } else {
        io.stdout(
          deleted
            ? `已删除配置 ${key}，回落到环境变量 / 默认值\n`
            : `配置 ${key} 不存在，无需删除\n`,
        );
      }
      return 0;
    }
    case 'set-traffic-token': {
      if (parsed.generate) {
        const plaintext = generateTrafficExportToken();
        const update = await setTrafficExportToken(plaintext, updatedBy);
        if (parsed.json) {
          writeJson(io, { token: plaintext, ...update });
        } else {
          io.stdout(
            [
              `已生成并写入流量导出令牌（${update.masked}，${update.updatedBy}）`,
              '',
              '明文令牌（仅本次显示，请立即保存）：',
              plaintext,
              '',
            ].join('\n'),
          );
        }
        return 0;
      }
      const plaintext = (await io.readStdin()).trim();
      if (plaintext.length === 0) {
        throw AppError.badRequest('请经 stdin 提供令牌明文，或使用 --generate 生成随机令牌');
      }
      const update = await setTrafficExportToken(plaintext, updatedBy);
      if (parsed.json) {
        writeJson(io, update);
      } else {
        io.stdout(`已写入流量导出令牌（${update.masked}，${update.updatedBy}）\n`);
      }
      return 0;
    }
    default:
      throw AppError.badRequest(`未知命令：${parsed.command}`);
  }
}

export async function runConfigCli(argv: readonly string[], io: CliIo): Promise<number> {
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

async function readProcessStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function main(): Promise<void> {
  const code = await runConfigCli(process.argv.slice(2), {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
    readStdin: readProcessStdin,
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
