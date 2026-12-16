import { describe, expect, it } from 'vitest';

import { siteMetaSchema } from './site.js';

describe('siteMetaSchema', () => {
  it('当同步数据齐全时应解析出完整元信息', () => {
    expect(
      siteMetaSchema.parse({
        version: '0.1.0.123',
        buildSha: 'abc1234',
        buildTime: '2026-12-15T08:00:00Z',
        dataUpdatedAt: '2026-12-15T08:01:40Z',
        dataVersion: '20261215T080000Z-1ebfc0e',
        stats: { items: 46321, npcs: 30171, zones: 2307, objects: 21583, quests: 9470 },
      }),
    ).toEqual({
      version: '0.1.0.123',
      buildSha: 'abc1234',
      buildTime: '2026-12-15T08:00:00Z',
      dataUpdatedAt: '2026-12-15T08:01:40Z',
      dataVersion: '20261215T080000Z-1ebfc0e',
      stats: { items: 46321, npcs: 30171, zones: 2307, objects: 21583, quests: 9470 },
    });
  });

  it('当没有任何可用同步记录时应允许数据字段全部为 null', () => {
    expect(
      siteMetaSchema.parse({
        version: 'dev',
        buildSha: 'dev',
        buildTime: '',
        dataUpdatedAt: null,
        dataVersion: null,
        stats: { items: null, npcs: null, zones: null, objects: null, quests: null },
      }).stats,
    ).toEqual({ items: null, npcs: null, zones: null, objects: null, quests: null });
  });

  it.each([
    [
      '缺少版本号',
      {
        version: '',
        buildSha: 'x',
        buildTime: '',
        dataUpdatedAt: null,
        dataVersion: null,
        stats: { items: null, npcs: null, zones: null, objects: null, quests: null },
      },
    ],
    [
      '缺少 stats',
      { version: '1', buildSha: 'x', buildTime: '', dataUpdatedAt: null, dataVersion: null },
    ],
    [
      'stats 缺少区域计数',
      {
        version: '1',
        buildSha: 'x',
        buildTime: '',
        dataUpdatedAt: null,
        dataVersion: null,
        stats: { items: null, npcs: null, objects: null, quests: null },
      },
    ],
    [
      'stats 缺少任务计数',
      {
        version: '1',
        buildSha: 'x',
        buildTime: '',
        dataUpdatedAt: null,
        dataVersion: null,
        stats: { items: null, npcs: null, zones: null, objects: null },
      },
    ],
    [
      '行数为负数',
      {
        version: '1',
        buildSha: 'x',
        buildTime: '',
        dataUpdatedAt: null,
        dataVersion: null,
        stats: { items: -1, npcs: 1, zones: 0, objects: 0, quests: 0 },
      },
    ],
  ])('当 %s 时应校验失败', (_case, input) => {
    expect(() => siteMetaSchema.parse(input)).toThrow();
  });
});
