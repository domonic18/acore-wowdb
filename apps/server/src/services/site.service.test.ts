import type { SiteStats } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import type { SiteSyncRunRow } from '../repositories/site.repo.js';
import { mergeSiteData } from './site.service.js';

function makeRow(
  syncVersion: string,
  finishedAt: string,
  stats: Record<string, unknown>,
): SiteSyncRunRow {
  return { syncVersion, stats, finishedAt: new Date(finishedAt) };
}

function statsOf(overrides: Partial<SiteStats>): SiteStats {
  return {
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
    sounds: null,
    ...overrides,
  };
}

describe('mergeSiteData', () => {
  it('当物品与 NPC 同步行都在时应按时间倒序合并计数并取最新时间为数据更新时间', () => {
    expect(
      mergeSiteData([
        makeRow('v-items', '2026-12-15T08:02:00.000Z', { items: 46321, limited: false }),
        makeRow('v-npcs', '2026-12-15T08:01:40.000Z', {
          creatures: 30171,
          spawns: 150768,
          limited: false,
        }),
      ]),
    ).toEqual({
      dataUpdatedAt: '2026-12-15T08:02:00.000Z',
      dataVersion: 'v-items',
      stats: statsOf({ items: 46321, npcs: 30171 }),
    });
  });

  it('当区域 / 物体 / 任务同步行也在时应一并合并其表行数', () => {
    expect(
      mergeSiteData([
        makeRow('v-objects', '2026-12-15T08:04:00.000Z', { objects: 21583, spawns: 96788 }),
        makeRow('v-quests', '2026-12-15T08:03:30.000Z', { quests: 9470, relations: 60216 }),
        makeRow('v-items', '2026-12-15T08:02:00.000Z', { items: 46321 }),
        makeRow('v-zones', '2026-12-15T08:01:40.000Z', { zones: 2307 }),
        makeRow('v-npcs', '2026-12-15T08:00:40.000Z', { creatures: 30171 }),
      ]),
    ).toEqual({
      dataUpdatedAt: '2026-12-15T08:04:00.000Z',
      dataVersion: 'v-objects',
      stats: statsOf({ items: 46321, npcs: 30171, zones: 2307, objects: 21583, quests: 9470 }),
    });
  });

  it('当法术同步行也在时应合并法术与坐骑计数', () => {
    expect(
      mergeSiteData([
        makeRow('v-spells', '2026-12-15T08:05:00.000Z', { spells: 50067, mounts: 450 }),
        makeRow('v-items', '2026-12-15T08:02:00.000Z', { items: 46321 }),
      ]),
    ).toEqual({
      dataUpdatedAt: '2026-12-15T08:05:00.000Z',
      dataVersion: 'v-spells',
      stats: statsOf({ items: 46321, spells: 50067, mounts: 450 }),
    });
  });

  it('当字典同步行也在时应合并套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币计数', () => {
    expect(
      mergeSiteData([
        makeRow('v-items', '2026-12-15T08:06:00.000Z', { items: 46321 }),
        makeRow('v-dict', '2026-12-15T08:05:30.000Z', {
          item_sets: 475,
          achievements: 1817,
          factions: 401,
          skill_lines: 150,
          events: 181,
          titles: 145,
          currencies: 27,
          search_index: 21986,
        }),
      ]),
    ).toEqual({
      dataUpdatedAt: '2026-12-15T08:06:00.000Z',
      dataVersion: 'v-items',
      stats: statsOf({
        items: 46321,
        itemSets: 475,
        achievements: 1817,
        factions: 401,
        skills: 150,
        events: 181,
        titles: 145,
        currencies: 27,
      }),
    });
  });

  it('当声音同步行也在时应合并声音计数', () => {
    expect(
      mergeSiteData([
        makeRow('v-sounds', '2026-12-17T08:07:00.000Z', { sounds: 12941, creature_sounds: 1 }),
        makeRow('v-items', '2026-12-15T08:02:00.000Z', { items: 46321 }),
      ]),
    ).toEqual({
      dataUpdatedAt: '2026-12-17T08:07:00.000Z',
      dataVersion: 'v-sounds',
      stats: statsOf({ items: 46321, sounds: 12941 }),
    });
  });

  it('当最新的行是限量冒烟时应跳过并沿用更早的全量行', () => {
    expect(
      mergeSiteData([
        makeRow('v-limited', '2026-12-15T09:00:00.000Z', { items: 7, limited: true }),
        makeRow('v-npcs', '2026-12-15T08:01:40.000Z', { creatures: 30171, limited: false }),
        makeRow('v-items', '2026-12-15T08:00:40.000Z', { items: 46321, limited: false }),
      ]),
    ).toEqual({
      dataUpdatedAt: '2026-12-15T08:01:40.000Z',
      dataVersion: 'v-npcs',
      stats: statsOf({ items: 46321, npcs: 30171 }),
    });
  });

  it.each([
    ['没有任何同步行', []],
    [
      '只有限量冒烟行',
      [makeRow('v-limited', '2026-12-15T09:00:00.000Z', { items: 7, limited: true })],
    ],
  ])('当 %s 时应返回 null', (_case, rows) => {
    expect(mergeSiteData(rows)).toBeNull();
  });

  it('当 stats_json 缺少或含非法计数时应把对应分区置为 null 而不是报错', () => {
    expect(
      mergeSiteData([
        makeRow('v-items', '2026-12-15T08:02:00.000Z', { items: 'many' }),
        makeRow('v-npcs', '2026-12-15T08:01:40.000Z', { creatures: -3 }),
      ]),
    ).toEqual({
      dataUpdatedAt: '2026-12-15T08:02:00.000Z',
      dataVersion: 'v-items',
      stats: statsOf({}),
    });
  });
});
