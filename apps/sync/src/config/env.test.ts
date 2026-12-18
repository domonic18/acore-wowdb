import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { env, resolveDataDir } from './env.js';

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
    expect(env.SYNC_CACHE_DIR).toBe(join(repoRoot, 'workspace/cache'));
  });
});
