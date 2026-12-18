import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';

vi.mock('../src/db/kysely.js', () => ({
  getDb: () => {
    throw new Error('unit test 无数据库');
  },
  closeDb: async () => undefined,
}));

describe('GET /healthz', () => {
  it('返回状态与构建信息，并回写 RequestID', async () => {
    const response = await request(createApp()).get('/healthz');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'ok',
      version: '0.1.0-test',
      buildSha: 'test',
      buildTime: '1970-01-01T00:00:00Z',
    });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('透传网关已分配的 RequestID', async () => {
    const response = await request(createApp()).get('/healthz').set('x-request-id', 'gateway-123');

    expect(response.headers['x-request-id']).toBe('gateway-123');
  });
});

describe('未知路由', () => {
  it('返回统一错误结构', async () => {
    const response = await request(createApp()).get('/api/v1/unknown');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: '资源不存在' } });
  });
});
