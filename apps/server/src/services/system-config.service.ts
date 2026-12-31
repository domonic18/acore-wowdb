import { randomBytes } from 'node:crypto';

import { POSITIVE_ID_PATTERN } from '@acore-wowdb/shared';

import { env } from '../config/env.js';
import { AppError } from '../errors/app-error.js';
import { logger } from '../middleware/logger.js';
import * as systemConfigRepo from '../repositories/system-config.repo.js';
import type { SystemConfigRow } from '../repositories/system-config.repo.js';
import { sha256Hex } from './crypto-helpers.js';

/** 可入库的运行期配置项（DB 优先，未录入的行回落环境变量 / 默认值） */
export const SYSTEM_CONFIG_KEYS = [
  'public_base_url',
  'cors_allowed_origins',
  'mcp_ip_rpm',
  'api_ip_rpm',
  'mcp_audit_timeout_ms',
  'traffic_export_token_hash',
  'edge_origin_token_hash',
  'traffic_track_enabled',
  'block_disguised_bots',
] as const;

export type SystemConfigKey = (typeof SYSTEM_CONFIG_KEYS)[number];

/** 密钥类配置：库中只存 SHA-256 哈希，CLI 掩码回显，`set` 拒绝明文写入（须经对应专用命令） */
const SECRET_TOKEN_WRITERS = {
  traffic_export_token_hash: 'set-traffic-token',
  edge_origin_token_hash: 'set-edge-origin-token',
} as const;
type SecretTokenKey = keyof typeof SECRET_TOKEN_WRITERS;
const SECRET_KEYS: ReadonlySet<SystemConfigKey> = new Set(
  Object.keys(SECRET_TOKEN_WRITERS) as SecretTokenKey[],
);

export const SECRET_TOKEN_MIN_LENGTH = 16;

/** 拦截伪装浏览器爬虫的默认值：无 env 回落，冷实例读库失败时同样生效（拦截只会少服务爬虫，不会误伤真人） */
const BLOCK_DISGUISED_BOTS_DEFAULT = true;

const SNAPSHOT_TTL_MS = 30_000;
/** 冷实例（尚无成功快照）读库失败后的重试间隔：不能按 30s 缓存环境变量回落值，否则派生库恢复后仍被当成「功能关闭」 */
const DEGRADED_RETRY_MS = 2_000;
const FAILURE_LOG_INTERVAL_MS = 60_000;
const MAX_LIMIT = 100_000;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export interface SystemConfig {
  readonly publicBaseUrl: string;
  readonly corsAllowedOrigins: readonly string[];
  readonly mcpIpRpm: number;
  /** 普通只读 API 每 IP 每分钟上限；0 = 关闭 */
  readonly apiIpRpm: number;
  readonly mcpAuditTimeoutMs: number;
  /** SHA-256 十六进制；空串 = 服务流量导出功能关闭 */
  readonly trafficExportTokenHash: string;
  /** SHA-256 十六进制；空串 = 不校验 CDN 回源令牌（接入 CDN 前的默认态） */
  readonly edgeOriginTokenHash: string;
  readonly trafficTrackEnabled: boolean;
  /** 是否拒绝「UA 自称浏览器但请求头不自洽」的伪装爬虫（403） */
  readonly blockDisguisedBots: boolean;
}

function parseOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

function validateBaseUrl(raw: string): string {
  const trimmed = raw.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw AppError.badRequest(`不是合法 URL：${raw}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw AppError.badRequest('URL 仅支持 http / https');
  }
  return trimmed.replace(/\/+$/, '');
}

function validateOrigins(raw: string): string {
  const origins = parseOrigins(raw);
  if (origins.length === 0) return '';
  for (const origin of origins) {
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw AppError.badRequest(`非法 Origin：${origin}`);
    }
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.origin !== origin) {
      throw AppError.badRequest(`非法 Origin（须为 http(s)://主机[:端口] 且不带路径）：${origin}`);
    }
  }
  return origins.join(',');
}

function validatePositiveInt(raw: string): string {
  const trimmed = raw.trim();
  if (!POSITIVE_ID_PATTERN.test(trimmed) || Number(trimmed) > MAX_LIMIT) {
    throw AppError.badRequest(`须为 1–${MAX_LIMIT} 的正整数`);
  }
  return trimmed;
}

function validateApiRateLimit(raw: string): string {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed) || Number(trimmed) > MAX_LIMIT) {
    throw AppError.badRequest(`须为 0–${MAX_LIMIT} 的整数（0 = 关闭普通 API 限流）`);
  }
  return trimmed;
}

/** 校验并规整单条配置值（供 CLI `set` 与读取时防脏数据共用） */
export function validateSystemConfigValue(key: SystemConfigKey, rawValue: string): string {
  switch (key) {
    case 'public_base_url':
      return validateBaseUrl(rawValue);
    case 'cors_allowed_origins':
      return validateOrigins(rawValue);
    case 'mcp_ip_rpm':
    case 'mcp_audit_timeout_ms':
      return validatePositiveInt(rawValue);
    case 'api_ip_rpm':
      return validateApiRateLimit(rawValue);
    case 'traffic_track_enabled':
    case 'block_disguised_bots': {
      const trimmed = rawValue.trim();
      if (trimmed !== 'true' && trimmed !== 'false') {
        throw AppError.badRequest('仅支持 true / false');
      }
      return trimmed;
    }
    case 'traffic_export_token_hash':
    case 'edge_origin_token_hash': {
      const trimmed = rawValue.trim();
      if (!SHA256_HEX_RE.test(trimmed)) {
        throw AppError.badRequest('须为 64 位小写十六进制 SHA-256');
      }
      return trimmed;
    }
  }
}

/** 环境变量回落快照（环境变量缺失时给默认值，保证 DB 故障时仍可启动服务） */
function envFallback(): SystemConfig {
  const token = env.TRAFFIC_EXPORT_TOKEN;
  return {
    publicBaseUrl: env.PUBLIC_BASE_URL ?? '',
    corsAllowedOrigins: parseOrigins(env.CORS_ALLOWED_ORIGINS),
    mcpIpRpm: env.MCP_IP_RPM,
    apiIpRpm: env.API_IP_RPM,
    mcpAuditTimeoutMs: env.MCP_AUDIT_TIMEOUT_MS,
    trafficExportTokenHash: token === '' ? '' : sha256Hex(token),
    // 无 env 回落：接入 CDN 并在网关配置好回源令牌头之前保持不校验
    edgeOriginTokenHash: '',
    trafficTrackEnabled: env.TRAFFIC_TRACK_ENABLED,
    blockDisguisedBots: BLOCK_DISGUISED_BOTS_DEFAULT,
  };
}

function readValidated<T>(
  rowsByKey: ReadonlyMap<string, string>,
  key: SystemConfigKey,
  parse: (value: string) => T,
  fallback: T,
): T {
  const raw = rowsByKey.get(key);
  if (raw === undefined) return fallback;
  try {
    return parse(raw);
  } catch (error) {
    logger.warn({ key, err: error }, '系统配置值非法，回落环境变量 / 默认值');
    return fallback;
  }
}

/** DB 行 + 环境变量回落 → 有效配置；单键脏数据只回落该键，不影响其它键 */
export function buildSystemConfig(rows: readonly SystemConfigRow[]): SystemConfig {
  const fallback = envFallback();
  const rowsByKey = new Map(rows.map((row) => [row.key, row.value]));
  return {
    publicBaseUrl: readValidated(
      rowsByKey,
      'public_base_url',
      (v) => validateSystemConfigValue('public_base_url', v),
      fallback.publicBaseUrl,
    ),
    corsAllowedOrigins: readValidated(
      rowsByKey,
      'cors_allowed_origins',
      (v) => parseOrigins(validateSystemConfigValue('cors_allowed_origins', v)),
      fallback.corsAllowedOrigins,
    ),
    mcpIpRpm: readValidated(
      rowsByKey,
      'mcp_ip_rpm',
      (v) => Number(validateSystemConfigValue('mcp_ip_rpm', v)),
      fallback.mcpIpRpm,
    ),
    apiIpRpm: readValidated(
      rowsByKey,
      'api_ip_rpm',
      (v) => Number(validateSystemConfigValue('api_ip_rpm', v)),
      fallback.apiIpRpm,
    ),
    mcpAuditTimeoutMs: readValidated(
      rowsByKey,
      'mcp_audit_timeout_ms',
      (v) => Number(validateSystemConfigValue('mcp_audit_timeout_ms', v)),
      fallback.mcpAuditTimeoutMs,
    ),
    trafficExportTokenHash: readValidated(
      rowsByKey,
      'traffic_export_token_hash',
      (v) => validateSystemConfigValue('traffic_export_token_hash', v),
      fallback.trafficExportTokenHash,
    ),
    edgeOriginTokenHash: readValidated(
      rowsByKey,
      'edge_origin_token_hash',
      (v) => validateSystemConfigValue('edge_origin_token_hash', v),
      fallback.edgeOriginTokenHash,
    ),
    trafficTrackEnabled: readValidated(
      rowsByKey,
      'traffic_track_enabled',
      (v) => validateSystemConfigValue('traffic_track_enabled', v) === 'true',
      fallback.trafficTrackEnabled,
    ),
    blockDisguisedBots: readValidated(
      rowsByKey,
      'block_disguised_bots',
      (v) => validateSystemConfigValue('block_disguised_bots', v) === 'true',
      fallback.blockDisguisedBots,
    ),
  };
}

interface ConfigSnapshot {
  readonly value: SystemConfig;
  readonly expiresAt: number;
  /** true = 本进程尚未成功读库，value 只是环境变量回落，不能据此判定「功能关闭」 */
  readonly degraded: boolean;
}

let snapshot: ConfigSnapshot | null = null;
let lastLoadFailureLogAt = 0;

/**
 * 读取运行期配置（进程内快照，TTL 30s）：改库后 ≤30s 热生效，避免每请求一击库。
 * 读库失败绝不抛出：保留上一次成功快照（如有），否则回落环境变量 / 默认值；
 * 冷实例的回落值只缓存 DEGRADED_RETRY_MS（尽快重试），告警 60s 节流。
 */
export async function getSystemConfig(now = Date.now()): Promise<SystemConfig> {
  if (snapshot !== null && now < snapshot.expiresAt) {
    return snapshot.value;
  }
  try {
    const rows = await systemConfigRepo.listSystemConfigRows();
    const value = buildSystemConfig(rows);
    snapshot = { value, expiresAt: now + SNAPSHOT_TTL_MS, degraded: false };
    return value;
  } catch (error) {
    if (now - lastLoadFailureLogAt > FAILURE_LOG_INTERVAL_MS) {
      lastLoadFailureLogAt = now;
      logger.warn(
        { err: error, hadSnapshot: !isSystemConfigDegraded() },
        '读取 wowdb_sys_config 失败，回落上次快照 / 环境变量',
      );
    }
    const degraded = isSystemConfigDegraded();
    const value = snapshot?.value ?? envFallback();
    snapshot = {
      value,
      expiresAt: now + (degraded ? DEGRADED_RETRY_MS : SNAPSHOT_TTL_MS),
      degraded,
    };
    return value;
  }
}

/** 同步取当前有效配置（不触发查库）：仅供已保证快照已加载的同步路径兜底，未加载时回落环境变量 */
export function peekSystemConfig(): SystemConfig {
  return snapshot?.value ?? envFallback();
}

/** 本进程尚未成功读库（当前值是环境变量回落）：靠库值判定开关的路径应报「暂不可用」而非「已关闭」 */
export function isSystemConfigDegraded(): boolean {
  return snapshot?.degraded ?? true;
}

export function resetSystemConfigCache(): void {
  snapshot = null;
  lastLoadFailureLogAt = 0;
}

function maskSecret(hash: string): string {
  return hash === '' ? '' : `sha256:${hash.slice(0, 12)}…`;
}

export interface SystemConfigEntry {
  readonly key: SystemConfigKey;
  readonly value: string;
  readonly isSecret: boolean;
  readonly source: 'db' | 'fallback';
  readonly updatedBy: string | null;
  readonly updatedAt: string | null;
}

function assertKnownKey(key: string): asserts key is SystemConfigKey {
  if (!(SYSTEM_CONFIG_KEYS as readonly string[]).includes(key)) {
    throw AppError.badRequest(`未知配置项：${key}（可用：${SYSTEM_CONFIG_KEYS.join(' / ')}）`);
  }
}

export async function listSystemConfigEntries(): Promise<SystemConfigEntry[]> {
  const rows = await systemConfigRepo.listSystemConfigRows();
  const rowsByKey = new Map(rows.map((row) => [row.key, row]));
  const current = buildSystemConfig(rows);
  const rendered: Readonly<Record<SystemConfigKey, string>> = {
    public_base_url: current.publicBaseUrl,
    cors_allowed_origins: current.corsAllowedOrigins.join(','),
    mcp_ip_rpm: String(current.mcpIpRpm),
    api_ip_rpm: String(current.apiIpRpm),
    mcp_audit_timeout_ms: String(current.mcpAuditTimeoutMs),
    traffic_export_token_hash: current.trafficExportTokenHash,
    edge_origin_token_hash: current.edgeOriginTokenHash,
    traffic_track_enabled: current.trafficTrackEnabled ? 'true' : 'false',
    block_disguised_bots: current.blockDisguisedBots ? 'true' : 'false',
  };
  return SYSTEM_CONFIG_KEYS.map((key) => {
    const row = rowsByKey.get(key);
    const isSecret = SECRET_KEYS.has(key);
    const raw = rendered[key];
    return {
      key,
      value: isSecret ? maskSecret(raw) : raw,
      isSecret,
      source: row ? 'db' : 'fallback',
      updatedBy: row?.updatedBy ?? null,
      updatedAt: row?.updatedAt.toISOString() ?? null,
    };
  });
}

export async function setSystemConfigValue(
  key: string,
  rawValue: string,
  updatedBy: string,
): Promise<SystemConfigEntry> {
  assertKnownKey(key);
  if (isSecretTokenKey(key)) {
    throw AppError.badRequest(
      `${key} 为密钥类配置，请用 ${SECRET_TOKEN_WRITERS[key]} 写入明文（库中只存哈希）`,
    );
  }
  const value = validateSystemConfigValue(key, rawValue);
  const row = await systemConfigRepo.upsertSystemConfigRow({
    key,
    value,
    isSecret: false,
    updatedBy,
  });
  resetSystemConfigCache();
  return {
    key,
    value,
    isSecret: false,
    source: 'db',
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function unsetSystemConfigValue(key: string): Promise<boolean> {
  assertKnownKey(key);
  const deleted = await systemConfigRepo.deleteSystemConfigRow(key);
  resetSystemConfigCache();
  return deleted;
}

function isSecretTokenKey(key: SystemConfigKey): key is SecretTokenKey {
  return SECRET_KEYS.has(key);
}

export interface SecretTokenUpdate {
  readonly masked: string;
  readonly updatedBy: string;
  readonly updatedAt: string;
}

async function setSecretToken(
  key: SecretTokenKey,
  label: string,
  plaintext: string,
  updatedBy: string,
): Promise<SecretTokenUpdate> {
  const token = plaintext.trim();
  if (token.length < SECRET_TOKEN_MIN_LENGTH) {
    throw AppError.badRequest(`${label}至少 ${SECRET_TOKEN_MIN_LENGTH} 个字符`);
  }
  const hash = sha256Hex(token);
  const row = await systemConfigRepo.upsertSystemConfigRow({
    key,
    value: hash,
    isSecret: true,
    updatedBy,
  });
  resetSystemConfigCache();
  return {
    masked: maskSecret(hash),
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function setTrafficExportToken(
  plaintext: string,
  updatedBy: string,
): Promise<SecretTokenUpdate> {
  return setSecretToken('traffic_export_token_hash', '流量导出令牌', plaintext, updatedBy);
}

/** CDN 回源令牌：明文配置在 CDN 的回源请求头里，库中只存哈希供服务端比对 */
export function setEdgeOriginToken(
  plaintext: string,
  updatedBy: string,
): Promise<SecretTokenUpdate> {
  return setSecretToken('edge_origin_token_hash', 'CDN 回源令牌', plaintext, updatedBy);
}

export function generateSecretToken(): string {
  return randomBytes(32).toString('hex');
}
