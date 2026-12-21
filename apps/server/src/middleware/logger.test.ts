import { Writable } from 'node:stream';

import express from 'express';
import pino from 'pino';
import { pinoHttp } from 'pino-http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { LOG_REDACT, sanitizeLoggedHeaders, serializeRequest } from './logger.js';

function captureApp(redact: typeof LOG_REDACT | undefined = undefined) {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  const app = express();
  app.use(
    pinoHttp({
      logger: pino({ level: 'info', redact }, stream),
      serializers: { req: serializeRequest },
    }),
  );
  app.get('/probe', (_req, res) => {
    res.end();
  });
  return { app, lines };
}

interface RequestLogLine {
  readonly req: { readonly headers: Record<string, string> };
}

async function firstRequestLog(lines: string[]): Promise<RequestLogLine> {
  const deadline = Date.now() + 1_000;
  while (Date.now() < deadline) {
    for (const line of lines) {
      const entry = JSON.parse(line) as Record<string, unknown>;
      if (entry.req !== undefined) return entry as unknown as RequestLogLine;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('未捕获到请求完成日志');
}

describe('访问日志请求头脱敏', () => {
  it('当请求带网关注入的 x-scf-private-* 头时应剔除后再落日志，其余头原样保留', async () => {
    const { app, lines } = captureApp();

    await request(app)
      .get('/probe')
      .set('user-agent', 'Mozilla/5.0 Chrome/159.0.0.0')
      .set('x-scf-request-id', 'req-1')
      .set('X-SCF-Private-Environment', '{"WOWDB_PG_URL":"postgresql://app:secret@db/acore_wowdb"}')
      .expect(200);

    const entry = await firstRequestLog(lines);
    expect(entry.req.headers).toMatchObject({
      host: expect.any(String),
      'user-agent': 'Mozilla/5.0 Chrome/159.0.0.0',
      'x-scf-request-id': 'req-1',
    });
    expect(JSON.stringify(entry)).not.toContain('x-scf-private');
    expect(JSON.stringify(entry)).not.toContain('secret@db');
  });

  it('当请求带 CDN 回源令牌头时应以 [redacted] 占位落日志而不是明文', async () => {
    const { app, lines } = captureApp(LOG_REDACT);

    await request(app)
      .get('/probe')
      .set('X-Edge-Origin-Token', 'edge-origin-secret-0123456789')
      .set('eo-client-ip', '203.0.113.7')
      .expect(200);

    const entry = await firstRequestLog(lines);
    expect(entry.req.headers['x-edge-origin-token']).toBe('[redacted]');
    expect(entry.req.headers['eo-client-ip']).toBe('203.0.113.7');
    expect(JSON.stringify(entry)).not.toContain('edge-origin-secret');
  });

  it.each([
    ['空请求头', {}],
    ['仅普通头', { accept: '*/*', 'x-forwarded-for': '1.2.3.4' }],
    [
      '混入私有头',
      {
        accept: '*/*',
        'x-scf-private-environment': '{}',
        'x-scf-private-role-name': 'SCF_QcsRole',
      },
    ],
  ])('sanitizeLoggedHeaders %s：只剔除 x-scf-private-*，不改动其余头', (_label, headers) => {
    const input = headers as Record<string, string>;
    const sanitized = sanitizeLoggedHeaders(input);
    const expected = Object.fromEntries(
      Object.entries(input).filter(([name]) => !name.toLowerCase().startsWith('x-scf-private-')),
    );
    expect(sanitized).toEqual(expected);
  });
});
