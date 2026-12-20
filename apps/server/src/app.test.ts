import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createApp, staticCacheControl } from './app.js';

vi.mock('../db/kysely.js', () => ({
  getDb: () => {
    throw new Error('unit test 无数据库');
  },
  closeDb: async () => undefined,
}));

vi.mock('../db/redis.js', () => ({
  getRedis: () => {
    throw new Error('unit test 无 Redis');
  },
  closeRedis: async () => undefined,
}));

vi.mock('../repositories/system-config.repo.js', () => ({
  listSystemConfigRows: vi.fn(async () => []),
  upsertSystemConfigRow: vi.fn(),
  deleteSystemConfigRow: vi.fn(),
}));

let publicDir: string;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  publicDir = await mkdtemp(path.join(os.tmpdir(), 'wowdb-public-'));
  await mkdir(path.join(publicDir, 'assets'));
  await mkdir(path.join(publicDir, 'embed'));
  await writeFile(path.join(publicDir, 'index.html'), '<!doctype html><title>wowdb</title>');
  await writeFile(path.join(publicDir, 'assets', 'app-abc123.js'), 'console.log(1)');
  await writeFile(path.join(publicDir, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  await writeFile(path.join(publicDir, 'embed', 'power.js'), 'window.power = {}');
  app = createApp({ publicDir });
});

afterAll(async () => {
  await rm(publicDir, { recursive: true, force: true });
});

describe('静态托管缓存头', () => {
  it.each([
    ['/assets/app-abc123.js', 'public, max-age=31536000, immutable', '带内容哈希的构建产物'],
    ['/favicon.svg', 'public, max-age=3600', '未哈希的静态文件'],
    ['/embed/power.js', 'public, max-age=3600', '未哈希的 Tooltip SDK'],
  ])('当请求 %s（%s）时应返回 Cache-Control: %s 且保留 ETag', async (route, cacheControl) => {
    const res = await request(app).get(route).expect(200);
    expect(res.headers['cache-control']).toBe(cacheControl);
    expect(res.headers.etag).toBeDefined();
  });

  it('当请求 /embed/power.js 带跨域 Origin 时应放开 CORS 供外站引用', async () => {
    const res = await request(app)
      .get('/embed/power.js')
      .set('origin', 'https://portal.example.com')
      .expect(200);
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });

  it('当请求 SPA 路径时应回落 index.html 且浏览器仍须重新验证', async () => {
    const res = await request(app).get('/item/25').expect(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.headers['cache-control']).toBe('public, max-age=0');
    expect(res.text).toContain('<title>wowdb</title>');
  });

  it('当请求未命中的 API 路径时应返回 JSON 404 而不是 SPA', async () => {
    const res = await request(app).get('/api/v1/nope').expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('staticCacheControl', () => {
  it.each([
    [path.join('assets', 'index-abc.js'), 'public, max-age=31536000, immutable'],
    [path.join('assets', 'nested', 'chunk.js'), 'public, max-age=31536000, immutable'],
    ['favicon.svg', 'public, max-age=3600'],
    [path.join('embed', 'power.js'), 'public, max-age=3600'],
    ['assets', 'public, max-age=3600'],
  ])('当相对路径为 %s 时应给出 %s', (relativePath, expected) => {
    expect(staticCacheControl(relativePath)).toBe(expected);
  });
});
