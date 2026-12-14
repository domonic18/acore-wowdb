import { expect, test } from '@playwright/test';

const baseUrl = process.env['E2E_BASE_URL'];

test.describe('健康检查', () => {
  test.skip(!baseUrl, '未设置 E2E_BASE_URL，跳过（先执行 make up 再运行 make test-e2e）');

  test('GET /healthz 返回 ok 与构建信息', async ({ request }) => {
    const response = await request.get('/healthz');

    expect(response.ok()).toBe(true);
    const body = (await response.json()) as { status: string; version: string; buildSha: string };
    expect(body.status).toBe('ok');
    expect(body.version).toBeTruthy();
    expect(body.buildSha).toBeTruthy();
  });
});
