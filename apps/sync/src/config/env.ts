import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePgUrl, type PgConnectionString } from '@acore-wowdb/db';
import { z } from 'zod';

/** pnpm 在 apps/sync 下启动 CLI，相对路径按 cwd 解析会错位到 apps/sync/workspace；统一以仓库根为基准 */
const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

export function resolveDataDir(dir: string): string {
  return isAbsolute(dir) ? dir : resolve(REPO_ROOT, dir);
}

/**
 * 同步器唯一配置入口（ESLint 静态守卫：除本文件外禁止读 process.env）。
 * ACORE_WORLD_* 凭据仅存在于 self-hosted runner / 本地，绝不注入 SCF 生产函数。
 */

/** COS 凭据必填口径：仅 ASSETS_SINK=cos 时由 CLI 用 cosEnvSchema 二次校验，缺省不影响其他命令 */
const cosRequired = {
  COS_SECRET_ID: z.string().min(1),
  COS_SECRET_KEY: z.string().min(1),
  COS_BUCKET: z.string().min(1),
  COS_REGION: z.string().min(1),
  COS_PREFIX: z.string().min(1),
};

/** acore-resouces 只读账号必填口径：图标源（ICON_SOURCE=acore-res）与预览图命令由 CLI 二次校验 */
const acoreResRequired = {
  ACORE_RES_BASE_URL: z.string().url(),
  ACORE_RES_USERNAME: z.string().min(1),
  ACORE_RES_PASSWORD: z.string().min(1),
};

export const cosEnvSchema = z.object(cosRequired);

/** S3 兼容对象存储只在 ASSETS_SINK=s3 时二次校验；region 通常取 auto（R2）或服务商区域。 */
const s3Required = {
  S3_ENDPOINT: z.string().url(),
  S3_BUCKET: z.string().min(1),
  S3_REGION: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_PREFIX: z.string().min(1),
};

export const s3EnvSchema = z.object(s3Required);
export const acoreResEnvSchema = z.object(acoreResRequired);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),

  // 源库：游戏 worldserver 最终库，严格只读、零 DDL
  ACORE_WORLD_MYSQL_HOST: z.string().min(1),
  ACORE_WORLD_MYSQL_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  ACORE_WORLD_MYSQL_USER: z.string().min(1),
  ACORE_WORLD_MYSQL_PASSWORD: z.string().default(''),
  ACORE_WORLD_MYSQL_DATABASE: z.string().min(1),

  // 目标库：派生库（PostgreSQL 16，35 张业务表事务化切表 + 4 张控制表；库名由连接串决定，本地 compose 默认 acore_wowdb）
  // 连接串（与 acore-manager 的 ACM_DB_URL 同口径）装载时即解析为连接参数，见下方 pgConn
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
  // migrate 表齐后授予控制表写权限的运行时角色（docker/postgres/init/01-init.sh 建库时创建，托管 PG 可改名）。
  // 仅小写：PG 对未加引号的角色名折叠为小写，带大写会查不到角色而静默跳过授权；63 = PG 标识符上限
  WOWDB_RUNTIME_ROLE: z
    .string()
    .regex(/^[a-z_][a-z0-9_]*$/)
    .max(63)
    .default('wowdb_app'),

  REDIS_URL: z.string().url().optional(),
  REDIS_KEY_PREFIX: z.string().min(1).default('wowdb:dev:'),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DBC_DIR: z.string().min(1).default('./workspace/dbc'),
  MPQ_DIR: z.string().min(1).default('./workspace/mpq'),
  /** PNG 转码（`assets maps upload` 地图贴图）：ffmpeg 可执行路径 */
  FFMPEG_PATH: z.string().min(1).default('ffmpeg'),

  // 图标源（`assets upload`）：acore-res = acore-resouces HTTP 整库（CI / runner 现状）；mpq = MPQ_DIR 归档 Interface\Icons BLP → sharp WebP
  ICON_SOURCE: z.enum(['acore-res', 'mpq']).default('acore-res'),
  // 资产落盘（四条 assets 管线）：cos = COS_*；s3 = S3_*；local = LOCAL_ASSETS_DIR
  ASSETS_SINK: z.enum(['cos', 'local', 's3']).default('cos'),
  LOCAL_ASSETS_DIR: z.string().min(1).default('./workspace/assets'),

  // COS 资产上传：仅资产子命令消费，缺省不影响其他命令（CLI 内按 ASSETS_SINK=cos 用 cosEnvSchema 二次校验 fail-fast）
  COS_SECRET_ID: cosRequired.COS_SECRET_ID.default(''),
  COS_SECRET_KEY: cosRequired.COS_SECRET_KEY.default(''),
  COS_BUCKET: cosRequired.COS_BUCKET.default(''),
  COS_REGION: cosRequired.COS_REGION.default('ap-beijing'),
  COS_PREFIX: cosRequired.COS_PREFIX.default('wowdb'),

  // S3 兼容资产上传：Cloudflare R2 / MinIO 等，仅 ASSETS_SINK=s3 时必填
  S3_ENDPOINT: s3Required.S3_ENDPOINT.default(''),
  S3_BUCKET: s3Required.S3_BUCKET.default(''),
  S3_REGION: s3Required.S3_REGION.default('auto'),
  S3_ACCESS_KEY_ID: s3Required.S3_ACCESS_KEY_ID.default(''),
  S3_SECRET_ACCESS_KEY: s3Required.S3_SECRET_ACCESS_KEY.default(''),
  S3_PREFIX: s3Required.S3_PREFIX.default('wowdb'),

  // 图标源 acore-resouces：本机 / self-hosted runner 上的只读账号 wowdb-sync
  ACORE_RES_BASE_URL: acoreResRequired.ACORE_RES_BASE_URL.default('http://127.0.0.1:8000'),
  ACORE_RES_USERNAME: acoreResRequired.ACORE_RES_USERNAME.default(''),
  ACORE_RES_PASSWORD: acoreResRequired.ACORE_RES_PASSWORD.default(''),
});

export type SyncEnv = z.infer<typeof envSchema>;

const parsedEnv = envSchema.parse(process.env);

export const env: SyncEnv = {
  ...parsedEnv,
  DBC_DIR: resolveDataDir(parsedEnv.DBC_DIR),
  MPQ_DIR: resolveDataDir(parsedEnv.MPQ_DIR),
  LOCAL_ASSETS_DIR: resolveDataDir(parsedEnv.LOCAL_ASSETS_DIR),
};

/** 派生库连接参数（host / port / user / password / database），连接池与集成测试的 *_test 安全守卫共用 */
export const pgConn: PgConnectionString = env.WOWDB_PG_URL;
