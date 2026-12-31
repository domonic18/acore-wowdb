import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { env } from '../config/env.js';
import * as systemConfigRepo from '../repositories/system-config.repo.js';
import type { SystemConfigRow } from '../repositories/system-config.repo.js';
import { sha256Hex } from './crypto-helpers.js';
import {
  SYSTEM_CONFIG_KEYS,
  buildSystemConfig,
  generateSecretToken,
  getSystemConfig,
  isSystemConfigDegraded,
  listSystemConfigEntries,
  peekSystemConfig,
  resetSystemConfigCache,
  setEdgeOriginToken,
  setSystemConfigValue,
  setTrafficExportToken,
  unsetSystemConfigValue,
  validateSystemConfigValue,
} from './system-config.service.js';

vi.mock('../repositories/system-config.repo.js', () => ({
  listSystemConfigRows: vi.fn(),
  upsertSystemConfigRow: vi.fn(),
  deleteSystemConfigRow: vi.fn(),
}));

const listRows = vi.mocked(systemConfigRepo.listSystemConfigRows);
const upsertRow = vi.mocked(systemConfigRepo.upsertSystemConfigRow);
const deleteRow = vi.mocked(systemConfigRepo.deleteSystemConfigRow);

function row(key: string, value: string, extra: Partial<SystemConfigRow> = {}): SystemConfigRow {
  return {
    key,
    value,
    isSecret: false,
    updatedBy: 'tester',
    updatedAt: new Date('2026-12-18T00:00:00Z'),
    ...extra,
  };
}

const ORIGINAL_ENV = {
  PUBLIC_BASE_URL: env.PUBLIC_BASE_URL,
  CORS_ALLOWED_ORIGINS: env.CORS_ALLOWED_ORIGINS,
  MCP_IP_RPM: env.MCP_IP_RPM,
  API_IP_RPM: env.API_IP_RPM,
  MCP_AUDIT_TIMEOUT_MS: env.MCP_AUDIT_TIMEOUT_MS,
  TRAFFIC_EXPORT_TOKEN: env.TRAFFIC_EXPORT_TOKEN,
  TRAFFIC_TRACK_ENABLED: env.TRAFFIC_TRACK_ENABLED,
};

beforeEach(() => {
  vi.clearAllMocks();
  resetSystemConfigCache();
});

afterEach(() => {
  env.PUBLIC_BASE_URL = ORIGINAL_ENV.PUBLIC_BASE_URL;
  env.CORS_ALLOWED_ORIGINS = ORIGINAL_ENV.CORS_ALLOWED_ORIGINS;
  env.MCP_IP_RPM = ORIGINAL_ENV.MCP_IP_RPM;
  env.API_IP_RPM = ORIGINAL_ENV.API_IP_RPM;
  env.MCP_AUDIT_TIMEOUT_MS = ORIGINAL_ENV.MCP_AUDIT_TIMEOUT_MS;
  env.TRAFFIC_EXPORT_TOKEN = ORIGINAL_ENV.TRAFFIC_EXPORT_TOKEN;
  env.TRAFFIC_TRACK_ENABLED = ORIGINAL_ENV.TRAFFIC_TRACK_ENABLED;
  resetSystemConfigCache();
});

describe('buildSystemConfig', () => {
  it('当 DB 有行时应优先于环境变量', () => {
    const config = buildSystemConfig([
      row('public_base_url', 'https://db.example.com'),
      row('cors_allowed_origins', 'https://a.example.com, https://b.example.com'),
      row('mcp_ip_rpm', '30'),
      row('api_ip_rpm', '90'),
      row('mcp_audit_timeout_ms', '1500'),
      row('traffic_export_token_hash', 'a'.repeat(64), { isSecret: true }),
      row('edge_origin_token_hash', 'b'.repeat(64), { isSecret: true }),
      row('traffic_track_enabled', 'false'),
      row('block_disguised_bots', 'false'),
    ]);
    expect(config).toEqual({
      publicBaseUrl: 'https://db.example.com',
      corsAllowedOrigins: ['https://a.example.com', 'https://b.example.com'],
      mcpIpRpm: 30,
      apiIpRpm: 90,
      mcpAuditTimeoutMs: 1500,
      trafficExportTokenHash: 'a'.repeat(64),
      edgeOriginTokenHash: 'b'.repeat(64),
      trafficTrackEnabled: false,
      blockDisguisedBots: false,
    });
  });

  it('当 DB 无行时应回落环境变量', () => {
    env.MCP_IP_RPM = 77;
    env.API_IP_RPM = 66;
    env.TRAFFIC_TRACK_ENABLED = true;
    const config = buildSystemConfig([]);
    expect(config.publicBaseUrl).toBe('http://127.0.0.1:9000');
    expect(config.corsAllowedOrigins).toEqual(['http://localhost:5173']);
    expect(config.mcpIpRpm).toBe(77);
    expect(config.apiIpRpm).toBe(66);
    expect(config.mcpAuditTimeoutMs).toBe(500);
    expect(config.trafficExportTokenHash).toBe(sha256Hex('test-traffic-token'));
    expect(config.trafficTrackEnabled).toBe(true);
    // 无 env 回落的开关：默认拦截伪装爬虫，非法值同样回落默认；CDN 回源令牌默认为空 = 不校验
    expect(config.blockDisguisedBots).toBe(true);
    expect(config.edgeOriginTokenHash).toBe('');
    expect(buildSystemConfig([row('edge_origin_token_hash', 'zzz')]).edgeOriginTokenHash).toBe('');
    expect(buildSystemConfig([row('block_disguised_bots', 'maybe')]).blockDisguisedBots).toBe(true);
  });

  it('当单键数据非法时应只回落该键且不影响其它键', () => {
    const config = buildSystemConfig([
      row('mcp_ip_rpm', 'abc'),
      row('api_ip_rpm', '-1'),
      row('public_base_url', 'https://db.example.com/'),
    ]);
    expect(config.mcpIpRpm).toBe(120);
    expect(config.apiIpRpm).toBe(0);
    expect(config.publicBaseUrl).toBe('https://db.example.com');
  });
});

describe('getSystemConfig / peekSystemConfig', () => {
  it('当快照未过期时应复用快照不再查库，过期后刷新', async () => {
    listRows.mockResolvedValue([row('mcp_ip_rpm', '42')]);
    const first = await getSystemConfig(1_000);
    const second = await getSystemConfig(10_000);
    expect(first.mcpIpRpm).toBe(42);
    expect(second).toBe(first);
    expect(listRows).toHaveBeenCalledTimes(1);
    await getSystemConfig(31_001);
    expect(listRows).toHaveBeenCalledTimes(2);
  });

  it('当读库失败且无快照时应回落环境变量不抛错，标记降级并在 2s 后重试，成功后解除降级', async () => {
    listRows.mockRejectedValue(new Error('db down'));
    await expect(getSystemConfig(1_000)).resolves.toMatchObject({ mcpIpRpm: 120 });
    expect(isSystemConfigDegraded()).toBe(true);
    await getSystemConfig(2_500);
    expect(listRows).toHaveBeenCalledTimes(1);
    listRows.mockResolvedValue([row('mcp_ip_rpm', '42')]);
    await expect(getSystemConfig(3_001)).resolves.toMatchObject({ mcpIpRpm: 42 });
    expect(isSystemConfigDegraded()).toBe(false);
  });

  it('当读库失败但有快照时应保留上次快照 30s 且不算降级', async () => {
    listRows.mockResolvedValueOnce([row('mcp_ip_rpm', '42')]);
    await getSystemConfig(1_000);
    listRows.mockRejectedValueOnce(new Error('db down'));
    await expect(getSystemConfig(60_000)).resolves.toMatchObject({ mcpIpRpm: 42 });
    expect(isSystemConfigDegraded()).toBe(false);
    listRows.mockRejectedValue(new Error('db down'));
    await expect(getSystemConfig(70_000)).resolves.toMatchObject({ mcpIpRpm: 42 });
    expect(listRows).toHaveBeenCalledTimes(2);
  });

  it('当快照未加载时 peekSystemConfig 应回落环境变量且视为降级，加载后返回快照值', async () => {
    expect(peekSystemConfig().mcpIpRpm).toBe(120);
    expect(isSystemConfigDegraded()).toBe(true);
    listRows.mockResolvedValue([row('mcp_ip_rpm', '9')]);
    await getSystemConfig(1_000);
    expect(peekSystemConfig().mcpIpRpm).toBe(9);
    expect(isSystemConfigDegraded()).toBe(false);
  });
});

describe('validateSystemConfigValue', () => {
  it.each([
    ['public_base_url', 'https://db.example.com/', 'https://db.example.com'],
    [
      'cors_allowed_origins',
      'https://a.example.com, http://b.example.com:8080 ',
      'https://a.example.com,http://b.example.com:8080',
    ],
    ['cors_allowed_origins', '', ''],
    ['mcp_ip_rpm', ' 60 ', '60'],
    ['api_ip_rpm', ' 90 ', '90'],
    ['api_ip_rpm', '0', '0'],
    ['mcp_audit_timeout_ms', '500', '500'],
    ['traffic_track_enabled', 'false', 'false'],
    ['block_disguised_bots', ' true ', 'true'],
    ['traffic_export_token_hash', 'f'.repeat(64), 'f'.repeat(64)],
    ['edge_origin_token_hash', 'e'.repeat(64), 'e'.repeat(64)],
  ] as const)('当 %s=%j 时应规整为 %j', (key, input, expected) => {
    expect(validateSystemConfigValue(key, input)).toBe(expected);
  });

  it.each([
    ['public_base_url', 'ftp://db.example.com'],
    ['public_base_url', 'not-a-url'],
    ['cors_allowed_origins', 'https://a.example.com/path'],
    ['cors_allowed_origins', 'javascript:alert(1)'],
    ['mcp_ip_rpm', '0'],
    ['mcp_ip_rpm', '1.5'],
    ['api_ip_rpm', '-1'],
    ['api_ip_rpm', '1.5'],
    ['mcp_audit_timeout_ms', '-5'],
    ['traffic_track_enabled', 'yes'],
    ['block_disguised_bots', '0'],
    ['traffic_export_token_hash', 'abc'],
    ['edge_origin_token_hash', 'abc'],
  ] as const)('当 %s=%j 时应拒绝', (key, input) => {
    expect(() => validateSystemConfigValue(key, input)).toThrowError(
      expect.objectContaining({ code: 'BAD_REQUEST' }),
    );
  });
});

describe('setSystemConfigValue / unsetSystemConfigValue', () => {
  it('当 key 合法时应规整后 upsert（is_secret=false）', async () => {
    upsertRow.mockResolvedValue(row('mcp_ip_rpm', '30'));
    const entry = await setSystemConfigValue('mcp_ip_rpm', ' 30 ', 'alice');
    expect(upsertRow).toHaveBeenCalledWith({
      key: 'mcp_ip_rpm',
      value: '30',
      isSecret: false,
      updatedBy: 'alice',
    });
    expect(entry).toMatchObject({ key: 'mcp_ip_rpm', value: '30', source: 'db' });
  });

  it('当 key 为密钥项或未知项时应拒绝且不写库，并指路专用命令', async () => {
    await expect(
      setSystemConfigValue('traffic_export_token_hash', 'f'.repeat(64), 'alice'),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: expect.stringContaining('set-traffic-token'),
    });
    await expect(
      setSystemConfigValue('edge_origin_token_hash', 'e'.repeat(64), 'alice'),
    ).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: expect.stringContaining('set-edge-origin-token'),
    });
    await expect(setSystemConfigValue('unknown_key', '1', 'alice')).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(upsertRow).not.toHaveBeenCalled();
  });

  it('当 unset 时应返回是否删除了行，未知 key 拒绝', async () => {
    deleteRow.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(unsetSystemConfigValue('mcp_ip_rpm')).resolves.toBe(true);
    await expect(unsetSystemConfigValue('mcp_ip_rpm')).resolves.toBe(false);
    await expect(unsetSystemConfigValue('nope')).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});

describe('setTrafficExportToken / setEdgeOriginToken', () => {
  it.each([
    ['流量导出令牌', setTrafficExportToken, 'traffic_export_token_hash'],
    ['CDN 回源令牌', setEdgeOriginToken, 'edge_origin_token_hash'],
  ] as const)('当 %s 明文长度足够时应只写入 SHA-256 哈希', async (_label, setToken, key) => {
    const plaintext = 'a'.repeat(32);
    upsertRow.mockResolvedValue(row(key, sha256Hex(plaintext), { isSecret: true }));
    const update = await setToken(`  ${plaintext}  `, 'alice');
    expect(upsertRow).toHaveBeenCalledWith({
      key,
      value: sha256Hex(plaintext),
      isSecret: true,
      updatedBy: 'alice',
    });
    expect(update.masked).toMatch(/^sha256:[0-9a-f]{12}…$/);
    expect(update.masked).not.toContain(plaintext);
  });

  it.each([
    ['流量导出令牌', setTrafficExportToken],
    ['CDN 回源令牌', setEdgeOriginToken],
  ] as const)('当 %s 明文过短时应拒绝', async (_label, setToken) => {
    await expect(setToken('short', 'alice')).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
    expect(upsertRow).not.toHaveBeenCalled();
  });

  it('当生成令牌时应为 64 位十六进制', () => {
    expect(generateSecretToken()).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('listSystemConfigEntries', () => {
  it('当列出配置时应掩码密钥并标注来源', async () => {
    listRows.mockResolvedValue([
      row('mcp_ip_rpm', '30'),
      row('traffic_export_token_hash', 'a'.repeat(64), { isSecret: true }),
      row('edge_origin_token_hash', 'b'.repeat(64), { isSecret: true }),
    ]);
    const entries = await listSystemConfigEntries();
    expect(entries.map((entry) => entry.key)).toEqual([...SYSTEM_CONFIG_KEYS]);
    const token = entries.find((entry) => entry.key === 'traffic_export_token_hash');
    expect(token).toMatchObject({
      isSecret: true,
      source: 'db',
      value: `sha256:${'a'.repeat(12)}…`,
    });
    expect(entries.find((entry) => entry.key === 'edge_origin_token_hash')).toMatchObject({
      isSecret: true,
      source: 'db',
      value: `sha256:${'b'.repeat(12)}…`,
    });
    expect(entries.find((entry) => entry.key === 'mcp_ip_rpm')).toMatchObject({
      value: '30',
      source: 'db',
    });
    expect(entries.find((entry) => entry.key === 'mcp_audit_timeout_ms')).toMatchObject({
      value: '500',
      source: 'fallback',
      updatedBy: null,
      updatedAt: null,
    });
  });
});
