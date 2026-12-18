import { parsePgUrl, type PgConnectionString } from '@acore-wowdb/db';
import { redisKeyPrefixForTarget } from '@acore-wowdb/shared';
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

  // 派生库连接串（与 acore-manager 的 ACM_DB_URL 同口径）：装载时即解析为连接参数，见下方 pgConn
  WOWDB_PG_URL: z.string().transform((value, ctx) => {
    const parsed = parsePgUrl(value);
    if (!parsed) {
      ctx.addIssue({
        code: 'custom',
        message: '须为 postgresql://用户:密码@主机[:端口]/库名 形式的 PostgreSQL 连接串',
        input: value,
      });
      return z.NEVER;
    }
    return parsed;
  }),

  REDIS_URL: z.string().url(),
  REDIS_KEY_PREFIX: z.string().min(1).default(redisKeyPrefixForTarget('dev')),

  // 以下 6 项运行时配置以 wowdb_sys_config 表为准（`make config` 写入，≤30s 热生效），env 仅作回落 / 默认值
  PUBLIC_BASE_URL: z.string().url().optional(),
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

/** 派生库连接参数（host / port / user / password / database），连接池与集成测试的 *_test 安全守卫共用 */
export const pgConn: PgConnectionString = env.WOWDB_PG_URL;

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
