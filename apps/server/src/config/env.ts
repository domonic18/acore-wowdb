import { z } from 'zod';

/**
 * 全仓唯一允许读取 process.env 的位置（ESLint 静态守卫）。
 * 模块加载即校验：缺失或非法直接 fail-fast，绝不带病启动。
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(9000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  WOWDB_MYSQL_HOST: z.string().min(1),
  WOWDB_MYSQL_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  WOWDB_MYSQL_USER: z.string().min(1),
  WOWDB_MYSQL_PASSWORD: z.string().default(''),
  WOWDB_MYSQL_DATABASE: z.string().min(1),

  REDIS_URL: z.string().url(),
  REDIS_KEY_PREFIX: z.string().min(1).default('wowdb:dev:'),

  PUBLIC_BASE_URL: z.string().url(),
  CORS_ALLOWED_ORIGINS: z.string().default(''),
  VITE_ASSET_BASE_URL: z.string().default(''),

  MCP_IP_RPM: z.coerce.number().int().positive().default(120),
  MCP_AUDIT_TIMEOUT_MS: z.coerce.number().int().positive().default(500),

  // 服务流量导出（契约 v1）：令牌为空 = 功能关闭（端点与不存在路径同为 404）；统计开关供 Redis 吃紧时一键停采
  TRAFFIC_EXPORT_TOKEN: z.string().default(''),
  TRAFFIC_TRACK_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),

  APP_VERSION: z.string().min(1).default('0.1.0'),
  BUILD_SHA: z.string().min(1).default('dev'),
  BUILD_TIME: z.string().default(''),
});

export type Env = z.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);

export const corsAllowedOrigins: string[] = env.CORS_ALLOWED_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);

function parseOrigin(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    return new URL(trimmed).origin;
  } catch {
    return null;
  }
}

export const assetOrigin: string | null = parseOrigin(env.VITE_ASSET_BASE_URL);
