import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { env } from '../config/env.js';
import { createApp } from '../app.js';

describe('GET /robots.txt', () => {
  afterEach(() => {
    env.APP_ENV = 'development';
  });

  it('当 APP_ENV=production 时应允许页面、只禁爬虫陷阱与后台 / 内部端点，且不禁 /api/v1', async () => {
    env.APP_ENV = 'production';
    const response = await request(createApp({ publicDir: null })).get('/robots.txt');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.headers['cache-control']).toBe('public, max-age=3600');
    expect(response.text.startsWith('User-agent: *\n')).toBe(true);
    expect(response.text).toContain('Allow: /');
    for (const path of ['/search', '/compare', '/admin', '/api/internal/', '/api/mcp']) {
      expect(response.text).toContain(`Disallow: ${path}`);
    }
    expect(response.text).toContain('Crawl-delay: 10');
    expect(response.text).not.toContain('Disallow: /api/v1');
  });

  it('当 APP_ENV 非 production 时应整站 Disallow 避免测试环境被索引', async () => {
    env.APP_ENV = 'development';
    const response = await request(createApp({ publicDir: null })).get('/robots.txt');

    expect(response.status).toBe(200);
    expect(response.text).toBe('User-agent: *\nDisallow: /\n');
  });
});
