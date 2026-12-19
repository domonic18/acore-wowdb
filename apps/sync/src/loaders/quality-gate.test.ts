import { describe, expect, it } from 'vitest';

import type { CarryOverCounts } from './carry-over.js';
import { runQualityGate, type QualityGateInput } from './quality-gate.js';
import type { WowDbClient } from './target-db.js';

type Rows = Array<Record<string, unknown>>;

function fakeDb(handler: (sql: string) => Rows | undefined): {
  db: WowDbClient;
  queries: string[];
} {
  const queries: string[] = [];
  const db = {
    query: async <T extends object>(sql: string): Promise<T[]> => {
      queries.push(sql);
      const rows = handler(sql);
      if (rows === undefined) throw new Error(`质量守卫发出未预期查询：${sql}`);
      return rows as T[];
    },
    execute: async () => ({ rowCount: 0 }),
    insertMany: async () => 0,
    withTransaction: async () => {
      throw new Error('质量守卫不应开启事务');
    },
    close: async () => undefined,
  } as unknown as WowDbClient;
  return { db, queries };
}

function baseInput(overrides: Partial<QualityGateInput> = {}): QualityGateInput {
  return {
    tables: [],
    expectedItems: null,
    expectedCreatures: null,
    ...overrides,
  };
}

const ALL_SCOPE_TABLES = [
  'wowdb_items',
  'wowdb_creatures',
  'wowdb_zones',
  'wowdb_objects',
  'wowdb_quests',
  'wowdb_quest_relations',
  'wowdb_spells',
  'wowdb_mounts',
  'wowdb_trainers',
  'wowdb_recipes',
  'wowdb_recipe_reagents',
  'wowdb_glyphs',
  'wowdb_skill_lines',
  'wowdb_talent_tabs',
  'wowdb_talents',
  'wowdb_item_sets',
  'wowdb_achievements',
  'wowdb_achievement_categories',
  'wowdb_achievement_criteria',
  'wowdb_factions',
  'wowdb_titles',
  'wowdb_currencies',
  'wowdb_events',
  'wowdb_models',
  'wowdb_previews',
  'wowdb_spell_relations',
  'wowdb_spawns',
  'wowdb_loot_index',
  'wowdb_item_sources',
  'wowdb_vendors',
  'wowdb_item_extended_costs',
  'wowdb_search_index',
] as const;

describe('runQualityGate', () => {
  it('当本轮未重建任何表时应直接通过且不发出任何查询', async () => {
    const { db, queries } = fakeDb(() => undefined);
    const result = await runQualityGate(db, baseInput());
    expect(result).toEqual({ passed: true, errors: [], warnings: [], metrics: {} });
    expect(queries).toEqual([]);
  });

  it('当物品影子表行数不足、名称空、主键重复且图标稀疏时应逐项报错并告警', async () => {
    const { db } = fakeDb((sql) => {
      if (sql.includes("FILTER (WHERE icon <> '')")) return [{ cnt: 100, hits: 10 }];
      if (sql.includes("FILTER (WHERE name_zh <> '')")) return [{ cnt: 100, hits: 50 }];
      if (sql.includes('GROUP BY id HAVING COUNT(*) > 1')) return [{ cnt: 2 }];
      if (sql.includes('FROM "wowdb_items__next"')) return [{ cnt: 97 }];
      return undefined;
    });
    const result = await runQualityGate(
      db,
      baseInput({ tables: ['wowdb_items'], expectedItems: 100 }),
    );
    expect(result.passed).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        '物品行数 97 低于源库 100 的 98%',
        expect.stringContaining('name_zh 非空率'),
        'wowdb_items 主键重复 2 个',
      ]),
    );
    expect(result.warnings).toEqual([expect.stringContaining('图标覆盖率')]);
    expect(result.metrics.items).toBe(97);
  });

  it('当物品影子表为空且非抽样模式时应报错', async () => {
    const { db } = fakeDb((sql) => {
      if (sql.includes('FILTER')) return [{ cnt: 0, hits: 0 }];
      if (sql.includes('GROUP BY')) return [{ cnt: 0 }];
      if (sql.includes('FROM "wowdb_items__next"')) return [{ cnt: 0 }];
      return undefined;
    });
    const result = await runQualityGate(db, baseInput({ tables: ['wowdb_items'] }));
    expect(result.passed).toBe(false);
    expect(result.errors).toContain('wowdb_items 影子表为空');
  });

  it('当计数查询返回空行时应把缺失行按 0 处理', async () => {
    const { db } = fakeDb(() => []);
    const result = await runQualityGate(db, baseInput({ tables: ['wowdb_factions'] }));
    expect(result.passed).toBe(false);
    expect(result.errors).toContain('wowdb_factions 影子表为空');
    expect(result.metrics.factions).toBe(0);
  });

  it('当抽样模式下游依赖表与附属表为空时应只告警不阻断', async () => {
    const { db } = fakeDb((sql) => {
      if (sql.includes('FILTER')) return [{ cnt: 0, hits: 0 }];
      if (sql.includes('GROUP BY')) return [{ cnt: 0 }];
      if (sql.includes('LEFT JOIN')) return [{ cnt: 0 }];
      if (/FROM "wowdb_(item_sets|mounts)__next"/.test(sql)) return [{ cnt: 0 }];
      return undefined;
    });
    const result = await runQualityGate(
      db,
      baseInput({ tables: ['wowdb_item_sets', 'wowdb_mounts'], limited: true }),
    );
    expect(result.passed).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([
      'wowdb_mounts 影子表为空（抽样模式，仅告警）',
      'wowdb_item_sets 影子表为空（抽样模式，仅告警）',
    ]);
  });

  it('当附属表唯一键冲突且外键悬空时应报告冲突组数与孤儿行', async () => {
    const { db } = fakeDb((sql) => {
      if (sql.includes('GROUP BY')) return [{ cnt: 1 }];
      if (sql.includes('LEFT JOIN')) return [{ cnt: 3 }];
      if (sql.includes('FROM "wowdb_trainers__next"')) return [{ cnt: 5 }];
      return undefined;
    });
    const result = await runQualityGate(db, baseInput({ tables: ['wowdb_trainers'] }));
    expect(result.passed).toBe(false);
    expect(result.errors).toEqual([
      'wowdb_trainers 唯一键冲突 1 组',
      'wowdb_trainers 有 3 行 creature_id 未命中 wowdb_creatures',
      'wowdb_trainers 有 3 行 spell_id 未命中 wowdb_spells',
    ]);
    expect(result.metrics.trainers_orphans_creature).toBe(3);
  });

  it('当附属表为空且非抽样模式时应报错', async () => {
    const { db } = fakeDb((sql) => {
      if (sql.includes('GROUP BY')) return [{ cnt: 0 }];
      if (sql.includes('LEFT JOIN')) return [{ cnt: 0 }];
      if (sql.includes('FROM "wowdb_glyphs__next"')) return [{ cnt: 0 }];
      return undefined;
    });
    const result = await runQualityGate(db, baseInput({ tables: ['wowdb_glyphs'] }));
    expect(result.passed).toBe(false);
    expect(result.errors).toContain('wowdb_glyphs 影子表为空');
  });

  it('当 carry-over 归属行数与切换前不一致时应报错并标示缺失归属为 0', async () => {
    const { db } = fakeDb((sql) => {
      if (sql.includes('GROUP BY entity_type')) {
        return [
          { entity_type: 'item', cnt: 7 },
          { entity_type: 'npc', cnt: 2 },
        ];
      }
      return undefined;
    });
    const carryOverCounts: CarryOverCounts = new Map([
      [
        'wowdb_search_index',
        new Map([
          ['item', 7],
          ['npc', 3],
          ['spell', 1],
        ]),
      ],
    ]);
    const result = await runQualityGate(
      db,
      baseInput({ tables: ['wowdb_search_index'], carryOverCounts }),
    );
    expect(result.passed).toBe(false);
    expect(result.errors).toEqual([
      'wowdb_search_index carry-over 归属 npc 行数 2 与切换前线上 3 不一致',
      'wowdb_search_index carry-over 归属 spell 行数 0 与切换前线上 1 不一致',
    ]);
  });

  it('当所有影子表都为空行时应逐表检查并全部报为空表', async () => {
    const { db } = fakeDb(() => [{ cnt: 0 }]);
    const result = await runQualityGate(db, baseInput({ tables: ALL_SCOPE_TABLES }));
    expect(result.passed).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        'wowdb_items 影子表为空',
        'wowdb_creatures 影子表为空',
        'wowdb_quest_relations 影子表为空',
        'wowdb_spells 影子表为空',
        'wowdb_vendors 影子表为空',
        'wowdb_spawns 影子表为空',
      ]),
    );
  });

  it('当所有计数都非零时应把冲突、孤儿与检索不一致逐项报为错误', async () => {
    const { db } = fakeDb(() => [{ cnt: 5 }]);
    const result = await runQualityGate(
      db,
      baseInput({
        tables: ALL_SCOPE_TABLES.filter((table) => table !== 'wowdb_skill_lines'),
      }),
    );
    expect(result.passed).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        'wowdb_quest_relations 唯一键冲突 5 组',
        'wowdb_quest_relations 有 5 行 quest_id 未命中 wowdb_quests',
        'wowdb_quest_relations 有 5 行 ref_id 未命中 wowdb_objects',
        'wowdb_spell_relations 有 5 行 spell_id 未命中 wowdb_spells',
        'wowdb_spell_relations 有 5 行 ref_id 未命中 wowdb_items',
        'wowdb_currencies 有 5 行 item_id 未命中 wowdb_items',
        'wowdb_previews 有 5 行 spell 的 entity_id 未命中 wowdb_spells',
        'wowdb_previews 唯一键冲突 5 组',
        'wowdb_spawns (entity_type, entity_id, guid) 重复 5 组',
        'wowdb_spawns 有 5 行 gameobject 的 entity_id 未命中 wowdb_objects',
        'wowdb_loot_index 有 5 行 drop_chance 越界',
        'wowdb_item_sources 有 5 行 item_id 未命中 wowdb_items',
        'wowdb_item_sources 唯一键冲突 5 组',
        'wowdb_vendors 有 5 行 creature_id 未命中 wowdb_creatures',
        'wowdb_vendors 有 5 行 item_id 未命中 wowdb_items',
        'wowdb_vendors 唯一键冲突 5 组',
        'wowdb_vendors 有 5 行 extended_cost_id 未命中 wowdb_item_extended_costs',
        '有 5 个 item 缺少 search_index 行',
        'search_index 有 5 行 item 悬空',
        'search_index 有 5 行 zone 悬空',
        'search_index 有 5 行 mount 悬空',
        '有 5 个专业缺少 search_index 行',
        'search_index 有 5 行 skill 悬空',
      ]),
    );
    expect(result.warnings).toEqual([
      expect.stringContaining('图标覆盖率仅'),
      expect.stringContaining('NPC 图标覆盖率仅'),
      expect.stringContaining('法术图标覆盖率仅'),
    ]);
  });

  it('当重建专业表时不应核对继承自上一轮的 skill 检索行', async () => {
    const { db, queries } = fakeDb(() => [{ cnt: 0 }]);
    await runQualityGate(
      db,
      baseInput({ tables: ['wowdb_search_index', 'wowdb_item_sets', 'wowdb_skill_lines'] }),
    );
    expect(queries.some((sql) => sql.includes("entity_type = 'skill'"))).toBe(false);
  });
});
