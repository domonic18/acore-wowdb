import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { McpTokenInfo } from '@acore-wowdb/shared';

import { AppError } from '../errors/app-error.js';

const tokenServiceMock = vi.hoisted(() => ({
  createMcpToken: vi.fn(),
  listMcpTokens: vi.fn(),
  rotateMcpToken: vi.fn(),
  revokeMcpToken: vi.fn(),
}));

const auditMock = vi.hoisted(() => ({
  cleanupExpiredAudit: vi.fn(),
  summarizeTokenUsage: vi.fn(),
  summarizeToolUsage: vi.fn(),
  DEFAULT_AUDIT_RETENTION_DAYS: 90,
}));

vi.mock('../services/mcp-token.service.js', () => tokenServiceMock);
vi.mock('../services/mcp-audit.service.js', () => auditMock);

const { parseArgv, runMcpTokenCli } = await import('./mcp-token.js');

const sampleToken: McpTokenInfo = {
  id: 7,
  name: 'ci-bot',
  tokenPrefix: 'acwdb_mcp_ab12••••xy90',
  status: 'active',
  scope: 'read_public',
  allowedTools: null,
  qpsLimit: 10,
  dailyLimit: 2000,
  expiresAt: null,
  lastUsedAt: null,
  createdAt: '2026-12-17T00:00:00.000Z',
};

function makeIo() {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    stdout,
    stderr,
    io: {
      stdout: (text: string) => stdout.push(text),
      stderr: (text: string) => stderr.push(text),
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('parseArgv', () => {
  it('当传入 --key value 与 --key=value 混合参数时应解析命令、位置参数与取值', () => {
    const parsed = parseArgv([
      'create',
      '--name',
      'ci-bot',
      '--scope=read_full',
      '--allowed-tools',
      'get_item,list_items',
      '--qps',
      '5',
      '--json',
    ]);
    expect(parsed.command).toBe('create');
    expect(parsed.values.name).toBe('ci-bot');
    expect(parsed.values.scope).toBe('read_full');
    expect(parsed.values['allowed-tools']).toBe('get_item,list_items');
    expect(parsed.values.qps).toBe('5');
    expect(parsed.json).toBe(true);
    expect(parsed.help).toBe(false);
  });

  it('当传入子命令位置参数与 -h 时应分别识别', () => {
    const parsed = parseArgv(['rotate', '12', '-h']);
    expect(parsed.command).toBe('rotate');
    expect(parsed.positionals).toEqual(['12']);
    expect(parsed.help).toBe(true);
  });

  it('当传入前导 -- 时应忽略该分隔符并正常解析', () => {
    const parsed = parseArgv(['--', 'list', '--json']);
    expect(parsed.command).toBe('list');
    expect(parsed.json).toBe(true);
  });

  it('当传入未知参数或缺失取值时应抛 BAD_REQUEST', () => {
    expect(() => parseArgv(['list', '--unknown', 'x'])).toThrowError(AppError);
    expect(() => parseArgv(['create', '--name'])).toThrowError(AppError);
  });
});

describe('runMcpTokenCli', () => {
  it('当执行 --help 时应输出用法并以 0 退出', async () => {
    const { stdout, io } = makeIo();
    const code = await runMcpTokenCli(['--help'], io);
    expect(code).toBe(0);
    expect(stdout.join('')).toContain('create --name');
  });

  it('当执行未知命令时应输出错误并以 1 退出', async () => {
    const { stderr, io } = makeIo();
    const code = await runMcpTokenCli(['explode'], io);
    expect(code).toBe(1);
    expect(stderr.join('')).toContain('未知命令');
  });

  it('当 create 缺少 --name 时应以 1 退出且不调用服务', async () => {
    const { stderr, io } = makeIo();
    const code = await runMcpTokenCli(['create'], io);
    expect(code).toBe(1);
    expect(stderr.join('')).toContain('--name');
    expect(tokenServiceMock.createMcpToken).not.toHaveBeenCalled();
  });

  it('当 create 参数合法时应输出一次明文令牌并返回 0', async () => {
    tokenServiceMock.createMcpToken.mockResolvedValue({
      token: sampleToken,
      plaintext: 'acwdb_mcp_plaintext',
    });
    const { stdout, io } = makeIo();
    const code = await runMcpTokenCli(
      ['create', '--name', 'ci-bot', '--scope', 'read_public', '--expires-days', '30'],
      io,
    );
    expect(code).toBe(0);
    const out = stdout.join('');
    expect(out).toContain('acwdb_mcp_plaintext');
    expect(out).toContain('Authorization: Bearer');
    expect(tokenServiceMock.createMcpToken).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'ci-bot',
        scope: 'read_public',
        allowedTools: null,
        qpsLimit: 10,
        dailyLimit: 2000,
        expiresAt: expect.any(Date),
      }),
    );
  });

  it('当 create 指定非法 scope 或非法工具名时应以 1 退出', async () => {
    const { stderr, io } = makeIo();
    expect(await runMcpTokenCli(['create', '--name', 'x', '--scope', 'admin'], io)).toBe(1);
    expect(stderr.join('')).toContain('scope');
    expect(
      await runMcpTokenCli(['create', '--name', 'x', '--allowed-tools', 'drop_tables'], io),
    ).toBe(1);
    expect(stderr.join('')).toContain('未知工具名');
  });

  it('当 create --json 时应输出可解析的 JSON', async () => {
    tokenServiceMock.createMcpToken.mockResolvedValue({
      token: sampleToken,
      plaintext: 'acwdb_mcp_plaintext',
    });
    const { stdout, io } = makeIo();
    const code = await runMcpTokenCli(['create', '--name', 'ci-bot', '--json'], io);
    expect(code).toBe(0);
    const parsed = JSON.parse(stdout.join('')) as {
      token: { id: number };
      plaintext: string;
    };
    expect(parsed.token.id).toBe(7);
    expect(parsed.plaintext).toBe('acwdb_mcp_plaintext');
  });

  it('当 list 无令牌时应提示暂无令牌', async () => {
    tokenServiceMock.listMcpTokens.mockResolvedValue([]);
    const { stdout, io } = makeIo();
    expect(await runMcpTokenCli(['list'], io)).toBe(0);
    expect(stdout.join('')).toContain('暂无 MCP 令牌');
  });

  it('当 rotate / revoke 的令牌不存在时应输出 NOT_FOUND 并返回 1', async () => {
    tokenServiceMock.rotateMcpToken.mockResolvedValue(null);
    tokenServiceMock.revokeMcpToken.mockResolvedValue(null);
    const { stderr, io } = makeIo();
    expect(await runMcpTokenCli(['rotate', '99'], io)).toBe(1);
    expect(await runMcpTokenCli(['revoke', '99'], io)).toBe(1);
    expect(stderr.join('')).toContain('NOT_FOUND');
  });

  it('当 rotate 缺少 ID 时应返回 1', async () => {
    const { stderr, io } = makeIo();
    expect(await runMcpTokenCli(['rotate'], io)).toBe(1);
    expect(stderr.join('')).toContain('令牌 ID');
  });

  it('当 revoke 成功时应输出吊销后的令牌信息', async () => {
    tokenServiceMock.revokeMcpToken.mockResolvedValue({ ...sampleToken, status: 'revoked' });
    const { stdout, io } = makeIo();
    expect(await runMcpTokenCli(['revoke', '7'], io)).toBe(0);
    expect(stdout.join('')).toContain('revoked');
  });

  it('当 stats 指定 --token-id 时应同时汇总令牌与按工具明细', async () => {
    auditMock.summarizeTokenUsage.mockResolvedValue([
      {
        tokenId: 7,
        tokenName: 'ci-bot',
        totalCalls: 3,
        okCalls: 2,
        errorCalls: 1,
        avgDurationMs: 12,
        lastCalledAt: '2026-12-17T00:00:00.000Z',
      },
    ]);
    auditMock.summarizeToolUsage.mockResolvedValue([
      {
        toolName: 'get_item',
        totalCalls: 3,
        okCalls: 2,
        errorCalls: 1,
        avgDurationMs: 12,
        lastCalledAt: '2026-12-17T00:00:00.000Z',
      },
    ]);
    const { stdout, io } = makeIo();
    const code = await runMcpTokenCli(['stats', '--days', '3', '--token-id', '7'], io);
    expect(code).toBe(0);
    expect(auditMock.summarizeTokenUsage).toHaveBeenCalledWith(3);
    expect(auditMock.summarizeToolUsage).toHaveBeenCalledWith(7, 3);
    const out = stdout.join('');
    expect(out).toContain('get_item');
    expect(out).toContain('ci-bot');
  });

  it('当 cleanup 未指定 --days 时应使用 90 天默认留存期', async () => {
    auditMock.cleanupExpiredAudit.mockResolvedValue(5);
    const { stdout, io } = makeIo();
    const code = await runMcpTokenCli(['cleanup'], io);
    expect(code).toBe(0);
    expect(auditMock.cleanupExpiredAudit).toHaveBeenCalledWith(90);
    expect(stdout.join('')).toContain('5');
  });
});
