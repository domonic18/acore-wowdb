import { beforeEach, describe, expect, it, vi } from 'vitest';

import * as systemConfigService from '../services/system-config.service.js';
import { parseArgv, runConfigCli, type CliIo } from './config.js';

vi.mock('../services/system-config.service.js', () => ({
  SYSTEM_CONFIG_KEYS: [],
  generateSecretToken: vi.fn(),
  listSystemConfigEntries: vi.fn(),
  setEdgeOriginToken: vi.fn(),
  setSystemConfigValue: vi.fn(),
  setTrafficExportToken: vi.fn(),
  unsetSystemConfigValue: vi.fn(),
}));

const listEntries = vi.mocked(systemConfigService.listSystemConfigEntries);
const setValue = vi.mocked(systemConfigService.setSystemConfigValue);
const unsetValue = vi.mocked(systemConfigService.unsetSystemConfigValue);
const setToken = vi.mocked(systemConfigService.setTrafficExportToken);
const setEdgeToken = vi.mocked(systemConfigService.setEdgeOriginToken);
const generateToken = vi.mocked(systemConfigService.generateSecretToken);

interface CapturedIo {
  readonly io: CliIo;
  readonly stdout: string[];
  readonly stderr: string[];
}

function createIo(stdin = ''): CapturedIo {
  const stdout: string[] = [];
  const stderr: string[] = [];
  return {
    io: {
      stdout: (text) => stdout.push(text),
      stderr: (text) => stderr.push(text),
      readStdin: async () => stdin,
    },
    stdout,
    stderr,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('parseArgv', () => {
  it('当带前导 -- 与 --key=value 时应正确解析', () => {
    const parsed = parseArgv(['--', 'set', 'mcp_ip_rpm', '60', '--by=alice', '--json']);
    expect(parsed).toMatchObject({
      command: 'set',
      positionals: ['mcp_ip_rpm', '60'],
      values: { by: 'alice' },
      json: true,
    });
    expect(parsed.flags.has('generate')).toBe(false);
  });

  it('当 set-traffic-token / set-edge-origin-token 带 --generate 时应收入自有布尔开关', () => {
    expect(parseArgv(['set-traffic-token', '--generate']).flags.has('generate')).toBe(true);
    expect(parseArgv(['set-edge-origin-token', '--generate']).flags.has('generate')).toBe(true);
  });

  it('当参数未知时应抛 400', () => {
    expect(() => parseArgv(['list', '--nope'])).toThrowError(
      expect.objectContaining({ code: 'BAD_REQUEST' }),
    );
  });
});

describe('runConfigCli', () => {
  it('当无参数时应输出用法', async () => {
    const captured = createIo();
    await expect(runConfigCli([], captured.io)).resolves.toBe(0);
    expect(captured.stdout.join('')).toContain('用法：config');
  });

  it('当 list 时应输出表格，--json 时输出 JSON', async () => {
    listEntries.mockResolvedValue([
      {
        key: 'mcp_ip_rpm',
        value: '30',
        isSecret: false,
        source: 'db',
        updatedBy: 'alice',
        updatedAt: '2026-12-18T00:00:00.000Z',
      },
    ]);
    const text = createIo();
    await expect(runConfigCli(['list'], text.io)).resolves.toBe(0);
    expect(text.stdout.join('')).toContain('mcp_ip_rpm');
    expect(text.stdout.join('')).toContain('30');

    const json = createIo();
    await expect(runConfigCli(['list', '--json'], json.io)).resolves.toBe(0);
    expect(JSON.parse(json.stdout.join(''))).toEqual([
      expect.objectContaining({ key: 'mcp_ip_rpm', source: 'db' }),
    ]);
  });

  it('当 set 时应用 --by 覆盖操作人，缺 value 时报错', async () => {
    setValue.mockResolvedValue({
      key: 'mcp_ip_rpm',
      value: '60',
      isSecret: false,
      source: 'db',
      updatedBy: 'alice',
      updatedAt: '2026-12-18T00:00:00.000Z',
    });
    const ok = createIo();
    await expect(runConfigCli(['set', 'mcp_ip_rpm', '60', '--by', 'alice'], ok.io)).resolves.toBe(
      0,
    );
    expect(setValue).toHaveBeenCalledWith('mcp_ip_rpm', '60', 'alice');
    expect(ok.stdout.join('')).toContain('已写入 mcp_ip_rpm = 60');

    const missing = createIo();
    await expect(runConfigCli(['set', 'mcp_ip_rpm'], missing.io)).resolves.toBe(1);
    expect(missing.stderr.join('')).toContain('set 需要 <key> <value>');
  });

  it('当 unset 时应输出删除结果', async () => {
    unsetValue.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const deleted = createIo();
    await expect(runConfigCli(['unset', 'mcp_ip_rpm'], deleted.io)).resolves.toBe(0);
    expect(deleted.stdout.join('')).toContain('已删除配置 mcp_ip_rpm');

    const absent = createIo();
    await expect(runConfigCli(['unset', 'mcp_ip_rpm'], absent.io)).resolves.toBe(0);
    expect(absent.stdout.join('')).toContain('不存在');
  });

  it('当 set-traffic-token --generate 时应输出一次明文并写入哈希', async () => {
    const plaintext = 'b'.repeat(64);
    generateToken.mockReturnValue(plaintext);
    setToken.mockResolvedValue({
      masked: `sha256:${'0'.repeat(12)}…`,
      updatedBy: 'alice',
      updatedAt: '2026-12-18T00:00:00.000Z',
    });
    const captured = createIo();
    await expect(
      runConfigCli(['set-traffic-token', '--generate', '--by', 'alice'], captured.io),
    ).resolves.toBe(0);
    expect(setToken).toHaveBeenCalledWith(plaintext, 'alice');
    expect(captured.stdout.join('')).toContain(plaintext);
  });

  it('当 set-edge-origin-token --generate 时应写入 CDN 回源令牌并输出一次明文', async () => {
    const plaintext = 'd'.repeat(64);
    generateToken.mockReturnValue(plaintext);
    setEdgeToken.mockResolvedValue({
      masked: `sha256:${'2'.repeat(12)}…`,
      updatedBy: 'alice',
      updatedAt: '2026-12-21T00:00:00.000Z',
    });
    const captured = createIo();
    await expect(
      runConfigCli(['set-edge-origin-token', '--generate', '--by', 'alice'], captured.io),
    ).resolves.toBe(0);
    expect(setEdgeToken).toHaveBeenCalledWith(plaintext, 'alice');
    expect(setToken).not.toHaveBeenCalled();
    expect(captured.stdout.join('')).toContain('CDN 回源令牌');
    expect(captured.stdout.join('')).toContain(plaintext);
  });

  it('当 set-traffic-token 从 stdin 读明文时应回显掩码而不回显明文', async () => {
    const plaintext = 'c'.repeat(32);
    setToken.mockResolvedValue({
      masked: `sha256:${'1'.repeat(12)}…`,
      updatedBy: 'bob',
      updatedAt: '2026-12-18T00:00:00.000Z',
    });
    const captured = createIo(`${plaintext}\n`);
    await expect(runConfigCli(['set-traffic-token', '--by', 'bob'], captured.io)).resolves.toBe(0);
    expect(setToken).toHaveBeenCalledWith(plaintext, 'bob');
    expect(captured.stdout.join('')).not.toContain(plaintext);
    expect(captured.stdout.join('')).toContain('sha256:');

    const empty = createIo('  \n');
    await expect(runConfigCli(['set-traffic-token'], empty.io)).resolves.toBe(1);
    expect(empty.stderr.join('')).toContain('请经 stdin 提供令牌明文');
  });

  it('当命令未知时应返回 1', async () => {
    const captured = createIo();
    await expect(runConfigCli(['bogus'], captured.io)).resolves.toBe(1);
    expect(captured.stderr.join('')).toContain('未知命令');
  });
});
