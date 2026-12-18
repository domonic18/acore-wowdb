import { describe, expect, it } from 'vitest';

import {
  SYNC_TARGET_ENVS,
  SITE_STAT_SOURCES,
  resolveSyncTargetEnv,
  siteMetaSchema,
  siteStatsSchema,
  syncRunStatsSchema,
} from './site.js';

const ALL_NULL_STATS = {
  items: null,
  npcs: null,
  zones: null,
  objects: null,
  quests: null,
  spells: null,
  mounts: null,
  itemSets: null,
  achievements: null,
  factions: null,
  skills: null,
  events: null,
  titles: null,
  currencies: null,
};

const FULL_STATS = {
  items: 46321,
  npcs: 30171,
  zones: 2307,
  objects: 21583,
  quests: 9470,
  spells: 50067,
  mounts: 514,
  itemSets: 509,
  achievements: 1817,
  factions: 401,
  skills: 150,
  events: 181,
  titles: 145,
  currencies: 27,
};

describe('siteMetaSchema', () => {
  it('当同步数据齐全时应解析出完整元信息', () => {
    expect(
      siteMetaSchema.parse({
        version: '0.1.0.123',
        buildSha: 'abc1234',
        buildTime: '2026-12-15T08:00:00Z',
        dataUpdatedAt: '2026-12-15T08:01:40Z',
        dataVersion: '20261215T080000Z-1ebfc0e',
        stats: FULL_STATS,
      }),
    ).toEqual({
      version: '0.1.0.123',
      buildSha: 'abc1234',
      buildTime: '2026-12-15T08:00:00Z',
      dataUpdatedAt: '2026-12-15T08:01:40Z',
      dataVersion: '20261215T080000Z-1ebfc0e',
      stats: FULL_STATS,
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
        stats: ALL_NULL_STATS,
      }).stats,
    ).toEqual(ALL_NULL_STATS);
  });

  it.each(['items', 'zones', 'quests', 'spells', 'mounts', 'itemSets', 'achievements', 'factions'])(
    '当 stats 缺少 %s 计数时应校验失败',
    (missing) => {
      const stats = Object.fromEntries(
        Object.entries(ALL_NULL_STATS).filter(([key]) => key !== missing),
      );
      expect(() =>
        siteMetaSchema.parse({
          version: '1',
          buildSha: 'x',
          buildTime: '',
          dataUpdatedAt: null,
          dataVersion: null,
          stats,
        }),
      ).toThrow();
    },
  );

  it.each(['skills', 'events', 'titles', 'currencies'])(
    '当 stats 缺少字典类 %s 计数时应校验失败',
    (missing) => {
      const stats = Object.fromEntries(
        Object.entries(ALL_NULL_STATS).filter(([key]) => key !== missing),
      );
      expect(() =>
        siteMetaSchema.parse({
          version: '1',
          buildSha: 'x',
          buildTime: '',
          dataUpdatedAt: null,
          dataVersion: null,
          stats,
        }),
      ).toThrow();
    },
  );

  it.each([
    [
      '缺少版本号',
      {
        version: '',
        buildSha: 'x',
        buildTime: '',
        dataUpdatedAt: null,
        dataVersion: null,
        stats: ALL_NULL_STATS,
      },
    ],
    [
      '缺少 stats',
      { version: '1', buildSha: 'x', buildTime: '', dataUpdatedAt: null, dataVersion: null },
    ],
    [
      '行数为负数',
      {
        version: '1',
        buildSha: 'x',
        buildTime: '',
        dataUpdatedAt: null,
        dataVersion: null,
        stats: { ...ALL_NULL_STATS, items: -1 },
      },
    ],
  ])('当 %s 时应校验失败', (_case, input) => {
    expect(() => siteMetaSchema.parse(input)).toThrow();
  });
});

describe('resolveSyncTargetEnv', () => {
  it('当环境取值应只包含 staging 与 production', () => {
    expect(SYNC_TARGET_ENVS).toEqual(['staging', 'production']);
  });

  it.each([
    ['当 APP_ENV 为 development 时应归入 staging', 'development', 'staging'],
    ['当 APP_ENV 为 staging 时应为 staging', 'staging', 'staging'],
    ['当 APP_ENV 为 production 时应为 production', 'production', 'production'],
  ])('%s', (_name, appEnv, expected) => {
    expect(resolveSyncTargetEnv(appEnv)).toBe(expected);
  });
});

describe('syncRunStatsSchema', () => {
  it('当 stats_json 含已知分区键与管道内部指标时应校验通过且原样透传未知键', () => {
    const input = {
      items: 46321,
      creatures: 30171,
      item_sets: 475,
      skill_lines: 150,
      limited: false,
      warnings: ['道具名称缺失率偏低'],
      redisPublished: true,
      spawns: 150768,
      skipped: { unreadableModels: 2 },
      name_rate: 0.999,
    };
    expect(syncRunStatsSchema.parse(input)).toEqual(input);
  });

  it('当失败行只有 error 与 limited 时应校验通过', () => {
    expect(syncRunStatsSchema.parse({ error: '守卫失败', limited: true })).toEqual({
      error: '守卫失败',
      limited: true,
    });
  });

  it.each([
    ['分区计数为负数', { items: -1 }],
    ['分区计数非整数', { creatures: 1.5 }],
    ['分区计数为字符串', { skill_lines: '150' }],
    ['分区计数为 null', { item_sets: null }],
    ['limited 非布尔', { limited: 'yes' }],
    ['warnings 非字符串数组', { warnings: [1] }],
    ['error 非字符串', { error: 42 }],
    ['redisPublished 非布尔', { redisPublished: 1 }],
  ])('当 stats_json 的 %s 时应校验失败', (_case, input) => {
    expect(() => syncRunStatsSchema.parse(input)).toThrow();
  });
});

describe('SITE_STAT_SOURCES', () => {
  it('应覆盖 siteStatsSchema 的全部字段且 jsonKey 都在 syncRunStatsSchema 中登记', () => {
    expect(SITE_STAT_SOURCES.map(([siteKey]) => siteKey).sort()).toEqual(
      Object.keys(siteStatsSchema.shape).sort(),
    );
    for (const [, jsonKey] of SITE_STAT_SOURCES) {
      expect(Object.keys(syncRunStatsSchema.shape)).toContain(jsonKey);
    }
  });
});
