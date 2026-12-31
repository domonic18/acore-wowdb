import { userInfo } from 'node:os';

import { AppError } from '../errors/app-error.js';
import {
  generateSecretToken,
  listSystemConfigEntries,
  setEdgeOriginToken,
  setSystemConfigValue,
  setTrafficExportToken,
  unsetSystemConfigValue,
  type SystemConfigEntry,
} from '../services/system-config.service.js';
import { createArgvParser, type ParsedArgv } from './argv.js';
import {
  classifyError,
  printTable,
  processIo,
  runCliEntry,
  writeJson,
  type CliIo as BaseCliIo,
} from './io.js';

/** config 独有的布尔开关只有 --generate（set-traffic-token / set-edge-origin-token 生成随机令牌） */
export const parseArgv = createArgvParser(['by'], ['generate']);

export interface CliIo extends BaseCliIo {
  readonly readStdin: () => Promise<string>;
}

function defaultOperator(): string {
  try {
    return userInfo().username;
  } catch {
    return 'unknown';
  }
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
  set-edge-origin-token [--generate] [--by <操作人>]
                                            写入 CDN 回源令牌（明文配到 CDN 的回源请求头，非空即开启校验）：
                                            同样只存哈希，--generate 生成随机令牌并仅在本次输出明文

配置项：
  public_base_url            对外访问根 URL（Tooltip / MCP 返回链接）
  cors_allowed_origins       允许跨域的 Origin 列表（逗号分隔，空 = 不放开）
  mcp_ip_rpm                 MCP 分域 IP 限流（每分钟请求数）
  api_ip_rpm                 普通只读 API 分域 IP 限流（每分钟请求数；0 = 关闭）
  mcp_audit_timeout_ms       MCP 审计写库超时（毫秒）
  traffic_track_enabled      流量统计采集开关（true / false）
  block_disguised_bots        拒绝伪装浏览器爬虫（UA 自称浏览器但请求头不自洽 → 403；true / false，默认 true）
  traffic_export_token_hash  流量导出令牌哈希（密钥，只能经 set-traffic-token 写入）
  edge_origin_token_hash     CDN 回源令牌哈希（密钥，只能经 set-edge-origin-token 写入；空 = 不校验回源令牌）

通用参数：
  --json                                    以 JSON 输出，便于脚本消费
  -h, --help                                显示本帮助
`;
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
    case 'set-traffic-token':
    case 'set-edge-origin-token': {
      const setToken =
        parsed.command === 'set-traffic-token' ? setTrafficExportToken : setEdgeOriginToken;
      const label = parsed.command === 'set-traffic-token' ? '流量导出令牌' : 'CDN 回源令牌';
      if (parsed.flags.has('generate')) {
        const plaintext = generateSecretToken();
        const update = await setToken(plaintext, updatedBy);
        if (parsed.json) {
          writeJson(io, { token: plaintext, ...update });
        } else {
          io.stdout(
            [
              `已生成并写入${label}（${update.masked}，${update.updatedBy}）`,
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
      const update = await setToken(plaintext, updatedBy);
      if (parsed.json) {
        writeJson(io, update);
      } else {
        io.stdout(`已写入${label}（${update.masked}，${update.updatedBy}）\n`);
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

void runCliEntry(import.meta.url, async () => {
  process.exitCode = await runConfigCli(process.argv.slice(2), {
    ...processIo,
    readStdin: readProcessStdin,
  });
});
