import { describe, expect, it } from 'vitest';

import {
  TRAFFIC_KINDS,
  trafficDayRowSchema,
  trafficExportSchema,
  trafficHourRowSchema,
} from './traffic.js';

const SAMPLE = {
  version: 1,
  service: 'acore-wowdb',
  generatedAt: '2026-12-18T02:05:00.000Z',
  range: { from: '2026-12-17T02:00:00.000Z', to: '2026-12-18T02:00:00.000Z' },
  hours: [
    {
      hour: '2026-12-18T01:00:00.000Z',
      partial: false,
      rows: [{ kind: 'page', route: 'item', status: 2, bot: false, pv: 123 }],
    },
  ],
  days: [{ day: '2026-12-18', kind: 'page', route: '*', bot: false, uv: 45 }],
};

describe('trafficExportSchema', () => {
  it('当载荷符合契约 v1 时应完整解析', () => {
    const parsed = trafficExportSchema.parse(SAMPLE);

    expect(parsed).toEqual(SAMPLE);
    expect(parsed.hours[0]?.rows[0]?.pv).toBe(123);
  });

  it('当出现未知 kind 与未知字段时应容忍 kind 并剥离字段', () => {
    const parsed = trafficExportSchema.parse({
      ...SAMPLE,
      futureField: 'ignored',
      hours: [
        {
          ...SAMPLE.hours[0],
          rows: [{ kind: 'websocket', route: '*', status: 2, bot: false, pv: 1, extra: 1 }],
        },
      ],
    });

    expect(parsed).not.toHaveProperty('futureField');
    expect(parsed.hours[0]?.rows[0]?.kind).toBe('websocket');
    expect(parsed.hours[0]?.rows[0]).not.toHaveProperty('extra');
  });

  it('当版本不是 1 时应拒绝', () => {
    expect(trafficExportSchema.safeParse({ ...SAMPLE, version: 2 }).success).toBe(false);
  });

  it('当 kind 超出 1–5 或 pv 为负时应拒绝', () => {
    expect(
      trafficHourRowSchema.safeParse({ kind: 'page', route: 'item', status: 6, bot: false, pv: 1 })
        .success,
    ).toBe(false);
    expect(
      trafficHourRowSchema.safeParse({ kind: 'page', route: 'item', status: 2, bot: false, pv: -1 })
        .success,
    ).toBe(false);
  });

  it('当 day 不是 YYYY-MM-DD 时应拒绝', () => {
    expect(
      trafficDayRowSchema.safeParse({
        day: '2026/12/18',
        kind: 'page',
        route: '*',
        bot: false,
        uv: 1,
      }).success,
    ).toBe(false);
  });

  it('当枚举生产者 kind 时应与契约顺序一致', () => {
    expect(TRAFFIC_KINDS).toEqual(['page', 'api', 'tooltip', 'embed', 'mcp', 'static', 'other']);
  });
});
