import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { env, resolveDataDir, s3EnvSchema } from './env.js';

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url));

describe('resolveDataDir', () => {
  it('当传入相对路径时应以仓库根为基准解析为绝对路径', () => {
    expect(resolveDataDir('./workspace/dbc')).toBe(join(repoRoot, 'workspace/dbc'));
  });

  it('当传入绝对路径时应原样返回', () => {
    expect(resolveDataDir('/data/wow/dbc')).toBe('/data/wow/dbc');
  });
});

describe('env 数据目录', () => {
  it('当未显式配置时应把默认相对路径解析到仓库根 workspace/ 下', () => {
    expect(env.DBC_DIR).toBe(join(repoRoot, 'workspace/dbc'));
    expect(env.MPQ_DIR).toBe(join(repoRoot, 'workspace/mpq'));
  });
});

describe('S3 资产出口配置', () => {
  const valid = {
    S3_ENDPOINT: 'https://objects.example.com',
    S3_BUCKET: 'asset-bucket',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: 'test-access-key',
    S3_SECRET_ACCESS_KEY: 'test-secret-key',
    S3_PREFIX: 'wowdb',
  };

  it('配置齐全时应通过二次校验', () => {
    expect(s3EnvSchema.parse(valid)).toEqual(valid);
  });

  it.each(['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const)(
    '%s 缺失或为空时应拒绝启动资产上传',
    (key) => {
      expect(s3EnvSchema.safeParse({ ...valid, [key]: '' }).success).toBe(false);
    },
  );
});
