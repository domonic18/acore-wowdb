import { z } from 'zod';

import { createPreviewSource, type PreviewSource } from '../assets/preview-source.js';
import { acoreResEnvSchema, env, pgConn } from '../config/env.js';

export const wowDbConfig = pgConn;

export const worldDbConfig = {
  host: env.ACORE_WORLD_MYSQL_HOST,
  port: env.ACORE_WORLD_MYSQL_PORT,
  user: env.ACORE_WORLD_MYSQL_USER,
  password: env.ACORE_WORLD_MYSQL_PASSWORD,
  database: env.ACORE_WORLD_MYSQL_DATABASE,
};

/** acore-resouces 只读账号：图标源（ICON_SOURCE=acore-res）、预览图同步 / 资产命令按需校验 */
export function requireAcoreResEnv(): z.infer<typeof acoreResEnvSchema> {
  const parsed = acoreResEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(
      `ACORE_RES_* 配置不全：${z.prettifyError(parsed.error)}（见 .env.example [acore-resouces]）`,
    );
  }
  return parsed.data;
}

export function previewsSourceFromEnv(): PreviewSource {
  const acoreRes = requireAcoreResEnv();
  return createPreviewSource({
    baseUrl: acoreRes.ACORE_RES_BASE_URL,
    username: acoreRes.ACORE_RES_USERNAME,
    password: acoreRes.ACORE_RES_PASSWORD,
  });
}
