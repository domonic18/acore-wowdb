import { describe, expect, it } from 'vitest';

import { env } from '../config/env.js';
import { createAssetsUploader } from './assets.js';

describe('资产出口分派', () => {
  it('S3 配置齐全时应创建上传器并使用独立前缀', () => {
    const selected = createAssetsUploader({
      ...env,
      ASSETS_SINK: 's3',
      S3_ENDPOINT: 'https://objects.example.com',
      S3_BUCKET: 'asset-bucket',
      S3_REGION: 'auto',
      S3_ACCESS_KEY_ID: 'test-access-key',
      S3_SECRET_ACCESS_KEY: 'test-secret-key',
      S3_PREFIX: 'wowdb',
    });

    expect(selected.keyPrefix).toBe('wowdb');
    expect(selected.uploader).toBeDefined();
  });

  it('S3 出口缺配置时应在产生网络请求前失败', () => {
    expect(() =>
      createAssetsUploader({
        ...env,
        ASSETS_SINK: 's3',
        S3_ENDPOINT: '',
        S3_BUCKET: '',
        S3_ACCESS_KEY_ID: '',
        S3_SECRET_ACCESS_KEY: '',
      }),
    ).toThrow('ASSETS_SINK=s3 但 S3 配置不全');
  });

  it('本地出口应保持既有目录与前缀语义', () => {
    const selected = createAssetsUploader({
      ...env,
      ASSETS_SINK: 'local',
      LOCAL_ASSETS_DIR: '/tmp/portal-assets-test',
      COS_PREFIX: 'custom-prefix',
    });

    expect(selected.keyPrefix).toBe('custom-prefix');
    expect(selected.uploader).toBeDefined();
  });
});
