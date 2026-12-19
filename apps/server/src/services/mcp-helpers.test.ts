import { describe, expect, it } from 'vitest';

import { summarizeArgs } from './mcp-audit.service.js';
import { beijingDayWindow } from './mcp-quota.service.js';
import { sha256Hex } from './crypto-helpers.js';
import { generateTokenSecret } from './mcp-token.service.js';

describe('generateTokenSecret', () => {
  it('当生成令牌时应符合 acwdb_mcp_ 前缀 + 32 位 base64url 格式且哈希为 64 位十六进制', () => {
    const secret = generateTokenSecret();
    expect(secret.plaintext).toMatch(/^acwdb_mcp_[A-Za-z0-9_-]{32}$/);
    expect(secret.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(secret.hash).toBe(sha256Hex(secret.plaintext));
    expect(secret.prefix).toContain('••••');
    expect(secret.prefix).toMatch(/^acwdb_mcp_[A-Za-z0-9_-]{4}••••[A-Za-z0-9_-]{4}$/);
  });

  it('当连续生成两次时应互不相同', () => {
    expect(generateTokenSecret().plaintext).not.toBe(generateTokenSecret().plaintext);
  });
});

describe('beijingDayWindow', () => {
  it.each([
    { nowMs: Date.UTC(2026, 11, 17, 15, 59, 59), dateKey: '2026-12-17', secondsToMidnight: 1 },
    { nowMs: Date.UTC(2026, 11, 17, 16, 0, 0), dateKey: '2026-12-18', secondsToMidnight: 86400 },
    { nowMs: Date.UTC(2026, 11, 17, 0, 0, 0), dateKey: '2026-12-17', secondsToMidnight: 57600 },
  ])(
    '当时间为 $nowMs 时北京时间日期应为 $dateKey 且距次日零点 $secondsToMidnight 秒',
    ({ nowMs, dateKey, secondsToMidnight }) => {
      expect(beijingDayWindow(nowMs)).toEqual({ dateKey, secondsToMidnight });
    },
  );
});

describe('summarizeArgs', () => {
  it('当入参含敏感键时应递归移除 token / secret / password / authorization / cookie', () => {
    const summary = summarizeArgs({
      itemId: 42,
      token: 'acwdb_mcp_secret',
      nested: { password: 'p', Authorization: 'Bearer x', cookie: 'c', keep: true },
    });
    expect(summary).toBe('{"itemId":42,"nested":{"keep":true}}');
  });

  it('当入参摘要超过 255 字符时应截断到 255', () => {
    const summary = summarizeArgs({ q: 'x'.repeat(400) });
    expect(summary).toHaveLength(255);
  });

  it('当入参不可序列化时应回退为空对象', () => {
    expect(summarizeArgs({ value: BigInt(1) })).toBe('{}');
    expect(summarizeArgs(undefined)).toBe('{}');
  });
});
