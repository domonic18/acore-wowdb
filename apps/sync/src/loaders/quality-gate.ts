import type { CarryOverCounts, CarryOverTableName } from './carry-over.js';
import { CARRY_OVER_TABLES } from './carry-over.js';
import { shadowName } from './scope.js';
import type { WowDbClient } from './target-db.js';

export interface QualityGateInput {
  readonly tables: readonly string[];
  /** 源库 item_template 行数；抽样模式（limited）或本轮未重建物品时传 null 跳过行数比对 */
  readonly expectedItems: number | null;
  /** 源库 creature_template 行数；抽样模式或本轮未重建 NPC 时传 null 跳过行数比对 */
  readonly expectedCreatures: number | null;
  /** AreaTable.dbc 行数；本轮未重建区域时传 null */
  readonly expectedZones?: number | null;
  /** 源库 gameobject_template 行数；抽样模式或本轮未重建物体时传 null */
  readonly expectedObjects?: number | null;
  /** 源库 npc_vendor 行数；本轮未重建商人时传 null */
  readonly expectedVendors?: number | null;
  /** 源库 quest_template 行数；抽样模式或本轮未重建任务时传 null */
  readonly expectedQuests?: number | null;
  /** 切换前各共享表中「本次不重建」归属的行数（表 → 归属 key → 行数），用于校验 carry-over 未丢失 */
  readonly carryOverCounts?: CarryOverCounts;
}

export interface QualityMetric {
  readonly name: string;
  readonly value: number;
}

export interface QualityGateResult {
  readonly passed: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly metrics: Readonly<Record<string, number>>;
}

interface CountRow extends Record<string, unknown> {
  cnt: number;
  hits?: number;
}

const MIN_NAME_ZH_RATE = 0.999;

/** 切表前守卫：任何 error 都会阻止 RENAME；warn 只记录到 stats_json */
export async function runQualityGate(
  db: WowDbClient,
  input: QualityGateInput,
): Promise<QualityGateResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const metrics: Record<string, number> = {};

  const includes = (table: string): boolean => input.tables.includes(table);
  /** 本轮重建的表取影子表，否则引用线上表（校验跨管道外键） */
  const ref = (table: string): string => (includes(table) ? shadowName(table) : `\`${table}\``);
  const count = async (sql: string): Promise<number> => {
    const rows = await db.query<CountRow>(sql);
    return Number(rows[0]?.cnt ?? 0);
  };
  const rate = async (sql: string): Promise<number> => {
    const rows = await db.query<CountRow>(sql);
    const total = Number(rows[0]?.cnt ?? 0);
    const hits = Number(rows[0]?.hits ?? 0);
    return total > 0 ? hits / total : 1;
  };

  /** 实体宽表通用检查：非空、行数下限、名称列非空率、主键唯一 */
  const checkEntityTable = async (
    table: string,
    label: string,
    expected: number | null,
    nameColumn: 'name_zh' | 'title_zh' = 'name_zh',
  ): Promise<number> => {
    const shadow = shadowName(table);
    const rows = await count(`SELECT COUNT(*) AS cnt FROM \`${shadow}\``);
    const metricKey = table.replace('wowdb_', '');
    metrics[metricKey] = rows;
    if (rows === 0) errors.push(`${table} 影子表为空`);
    if (expected !== null && rows < expected * 0.98) {
      errors.push(`${label}行数 ${rows} 低于源库 ${expected} 的 98%`);
    }
    const nameRate = await rate(
      `SELECT COUNT(*) AS cnt, SUM(${nameColumn} <> '') AS hits FROM \`${shadow}\``,
    );
    metrics[`${metricKey}_${nameColumn}_rate`] = Number(nameRate.toFixed(6));
    if (nameRate < MIN_NAME_ZH_RATE) {
      errors.push(
        `${label} ${nameColumn} 非空率 ${nameRate.toFixed(4)} 低于 ${(MIN_NAME_ZH_RATE * 100).toFixed(1)}%`,
      );
    }
    const duplicateIds = await count(
      `SELECT COUNT(*) AS cnt FROM (SELECT id FROM \`${shadow}\` GROUP BY id HAVING COUNT(*) > 1) d`,
    );
    metrics[`${metricKey}_duplicate_ids`] = duplicateIds;
    if (duplicateIds > 0) errors.push(`${table} 主键重复 ${duplicateIds} 个`);
    return rows;
  };

  let itemCount = 0;
  if (includes('wowdb_items')) {
    itemCount = await checkEntityTable('wowdb_items', '物品', input.expectedItems);
    const items = shadowName('wowdb_items');

    const iconRate = await rate(
      `SELECT COUNT(*) AS cnt, SUM(icon <> '') AS hits FROM \`${items}\``,
    );
    metrics.icon_rate = Number(iconRate.toFixed(6));
    if (iconRate < 0.5) {
      warnings.push(`图标覆盖率仅 ${(iconRate * 100).toFixed(1)}%（图标资产管线为后续迭代）`);
    }
  }

  let creatureCount = 0;
  if (includes('wowdb_creatures')) {
    creatureCount = await checkEntityTable('wowdb_creatures', 'NPC', input.expectedCreatures);
    const creatures = shadowName('wowdb_creatures');

    // 本服 PortraitTextureName / 家族 IconFile 合计仅覆盖约 5% 的模板，属数据事实而非同步缺陷
    const iconRate = await rate(
      `SELECT COUNT(*) AS cnt, SUM(icon <> '') AS hits FROM \`${creatures}\``,
    );
    metrics.creature_icon_rate = Number(iconRate.toFixed(6));
    if (iconRate < 0.5) {
      warnings.push(`NPC 图标覆盖率仅 ${(iconRate * 100).toFixed(1)}%（DBC 头像数据本身稀疏）`);
    }
  }

  if (includes('wowdb_zones')) {
    await checkEntityTable('wowdb_zones', '区域', input.expectedZones ?? null);
  }

  let objectCount = 0;
  if (includes('wowdb_objects')) {
    objectCount = await checkEntityTable('wowdb_objects', '物体', input.expectedObjects ?? null);
  }

  let questCount = 0;
  if (includes('wowdb_quests')) {
    questCount = await checkEntityTable(
      'wowdb_quests',
      '任务',
      input.expectedQuests ?? null,
      'title_zh',
    );
  }

  if (includes('wowdb_quest_relations')) {
    const questRelations = shadowName('wowdb_quest_relations');
    metrics.quest_relations = await count(`SELECT COUNT(*) AS cnt FROM \`${questRelations}\``);
    if (metrics.quest_relations === 0) errors.push('wowdb_quest_relations 影子表为空');
    const dupKeys = await count(
      `SELECT COUNT(*) AS cnt FROM (SELECT quest_id, relation_type, ref_id FROM \`${questRelations}\`
         GROUP BY quest_id, relation_type, ref_id HAVING COUNT(*) > 1) d`,
    );
    if (dupKeys > 0) errors.push(`wowdb_quest_relations 唯一键冲突 ${dupKeys} 组`);
    const questOrphans = await count(
      `SELECT COUNT(*) AS cnt FROM \`${questRelations}\` r LEFT JOIN ${ref('wowdb_quests')} q ON q.id = r.quest_id
         WHERE q.id IS NULL`,
    );
    if (questOrphans > 0) {
      errors.push(`wowdb_quest_relations 有 ${questOrphans} 行 quest_id 未命中 wowdb_quests`);
    }
    // ref_id 的指向随关系类型变化：系列 / 互斥 / 面包屑指向任务，接 / 交与目标指向生物 / 物体，物品类指向物品
    const refTargets: ReadonlyArray<[string, string, string]> = [
      [
        "'prev_quest','next_quest','prev_quest_neg','exclusive_group','breadcrumb','reward_next_quest'",
        'wowdb_quests',
        'quest',
      ],
      ["'starter_npc','ender_npc','objective_npc'", 'wowdb_creatures', 'creature'],
      ["'starter_object','ender_object','objective_object'", 'wowdb_objects', 'object'],
      [
        "'starter_item','provided_item','reward_item','reward_choice_item','required_item'",
        'wowdb_items',
        'item',
      ],
    ];
    for (const [types, targetTable, label] of refTargets) {
      const orphans = await count(
        `SELECT COUNT(*) AS cnt FROM \`${questRelations}\` r LEFT JOIN ${ref(targetTable)} t ON t.id = r.ref_id
           WHERE r.relation_type IN (${types}) AND t.id IS NULL`,
      );
      metrics[`quest_relation_orphans_${label}`] = orphans;
      if (orphans > 0) {
        errors.push(`wowdb_quest_relations 有 ${orphans} 行 ref_id 未命中 ${targetTable}`);
      }
    }
  }

  if (includes('wowdb_spawns')) {
    const spawns = shadowName('wowdb_spawns');
    const spawnCount = await count(`SELECT COUNT(*) AS cnt FROM \`${spawns}\``);
    metrics.spawns = spawnCount;
    if (spawnCount === 0) {
      errors.push('wowdb_spawns 影子表为空');
    }

    for (const [entityType, entityTable] of [
      ['creature', 'wowdb_creatures'],
      ['gameobject', 'wowdb_objects'],
    ] as const) {
      const orphans = await count(
        `SELECT COUNT(*) AS cnt FROM \`${spawns}\` s LEFT JOIN ${ref(entityTable)} e ON e.id = s.entity_id
           WHERE s.entity_type = '${entityType}' AND e.id IS NULL`,
      );
      metrics[`spawn_orphans_${entityType}`] = orphans;
      if (orphans > 0) {
        errors.push(
          `wowdb_spawns 有 ${orphans} 行 ${entityType} 的 entity_id 未命中 ${entityTable}`,
        );
      }
    }

    const dupKeys = await count(
      `SELECT COUNT(*) AS cnt FROM (SELECT entity_type, entity_id, guid FROM \`${spawns}\`
         GROUP BY entity_type, entity_id, guid HAVING COUNT(*) > 1) d`,
    );
    metrics.spawn_duplicate_keys = dupKeys;
    if (dupKeys > 0) {
      errors.push(`wowdb_spawns (entity_type, entity_id, guid) 重复 ${dupKeys} 组`);
    }
  }

  if (includes('wowdb_loot_index')) {
    const loot = shadowName('wowdb_loot_index');
    const items = ref('wowdb_items');
    metrics.loot_index = await count(`SELECT COUNT(*) AS cnt FROM \`${loot}\``);
    const badChance = await count(
      `SELECT COUNT(*) AS cnt FROM \`${loot}\` WHERE drop_chance < 0 OR drop_chance > 100`,
    );
    if (badChance > 0) errors.push(`wowdb_loot_index 有 ${badChance} 行 drop_chance 越界`);
    const orphans = await count(
      `SELECT COUNT(*) AS cnt FROM \`${loot}\` l LEFT JOIN ${items} i ON i.id = l.item_id WHERE i.id IS NULL`,
    );
    if (orphans > 0) errors.push(`wowdb_loot_index 有 ${orphans} 行 item_id 未命中 wowdb_items`);
  }

  if (includes('wowdb_item_sources')) {
    const sources = shadowName('wowdb_item_sources');
    const items = ref('wowdb_items');
    metrics.item_sources = await count(`SELECT COUNT(*) AS cnt FROM \`${sources}\``);
    const badChance = await count(
      `SELECT COUNT(*) AS cnt FROM \`${sources}\` WHERE drop_chance < 0 OR drop_chance > 100`,
    );
    if (badChance > 0) errors.push(`wowdb_item_sources 有 ${badChance} 行 drop_chance 越界`);
    const orphans = await count(
      `SELECT COUNT(*) AS cnt FROM \`${sources}\` s LEFT JOIN ${items} i ON i.id = s.item_id WHERE i.id IS NULL`,
    );
    if (orphans > 0) errors.push(`wowdb_item_sources 有 ${orphans} 行 item_id 未命中 wowdb_items`);
    const dupKeys = await count(
      `SELECT COUNT(*) AS cnt FROM (SELECT item_id, source_type, ref_type, ref_id, difficulty_tag
         FROM \`${sources}\` GROUP BY item_id, source_type, ref_type, ref_id, difficulty_tag HAVING COUNT(*) > 1) d`,
    );
    if (dupKeys > 0) errors.push(`wowdb_item_sources 唯一键冲突 ${dupKeys} 组`);
    metrics.items_with_source = await count(
      `SELECT COUNT(DISTINCT item_id) AS cnt FROM \`${sources}\``,
    );
  }

  if (includes('wowdb_vendors')) {
    const vendors = shadowName('wowdb_vendors');
    metrics.vendors = await count(`SELECT COUNT(*) AS cnt FROM \`${vendors}\``);
    if (metrics.vendors === 0) errors.push('wowdb_vendors 影子表为空');
    // 源表少量行引用负数 / 不存在的物品会被过滤，98% 下限容忍这部分
    const expectedVendors = input.expectedVendors ?? null;
    if (expectedVendors !== null && metrics.vendors < expectedVendors * 0.98) {
      errors.push(`商人货架行数 ${metrics.vendors} 低于源库 ${expectedVendors} 的 98%`);
    }
    const creatureOrphans = await count(
      `SELECT COUNT(*) AS cnt FROM \`${vendors}\` v LEFT JOIN ${ref('wowdb_creatures')} c ON c.id = v.creature_id
         WHERE c.id IS NULL`,
    );
    if (creatureOrphans > 0) {
      errors.push(`wowdb_vendors 有 ${creatureOrphans} 行 creature_id 未命中 wowdb_creatures`);
    }
    const itemOrphans = await count(
      `SELECT COUNT(*) AS cnt FROM \`${vendors}\` v LEFT JOIN ${ref('wowdb_items')} i ON i.id = v.item_id
         WHERE i.id IS NULL`,
    );
    if (itemOrphans > 0)
      errors.push(`wowdb_vendors 有 ${itemOrphans} 行 item_id 未命中 wowdb_items`);
    const dupKeys = await count(
      `SELECT COUNT(*) AS cnt FROM (SELECT creature_id, item_id, extended_cost_id FROM \`${vendors}\`
         GROUP BY creature_id, item_id, extended_cost_id HAVING COUNT(*) > 1) d`,
    );
    if (dupKeys > 0) errors.push(`wowdb_vendors 唯一键冲突 ${dupKeys} 组`);
  }

  if (includes('wowdb_item_extended_costs')) {
    const costs = shadowName('wowdb_item_extended_costs');
    metrics.item_extended_costs = await count(`SELECT COUNT(*) AS cnt FROM \`${costs}\``);
    if (includes('wowdb_vendors')) {
      const vendors = shadowName('wowdb_vendors');
      const orphans = await count(
        `SELECT COUNT(*) AS cnt FROM \`${vendors}\` v LEFT JOIN \`${costs}\` x ON x.id = v.extended_cost_id
           WHERE v.extended_cost_id <> 0 AND x.id IS NULL`,
      );
      if (orphans > 0) {
        errors.push(
          `wowdb_vendors 有 ${orphans} 行 extended_cost_id 未命中 wowdb_item_extended_costs`,
        );
      }
    }
  }

  if (includes('wowdb_search_index')) {
    const search = shadowName('wowdb_search_index');
    const rebuiltEntities: ReadonlyArray<[string, string, number]> = [
      ['item', 'wowdb_items', itemCount],
      ['npc', 'wowdb_creatures', creatureCount],
      ['object', 'wowdb_objects', objectCount],
      ['quest', 'wowdb_quests', questCount],
    ];
    for (const [entityType, entityTable, entityCount] of rebuiltEntities) {
      if (!includes(entityTable)) continue;
      const entity = shadowName(entityTable);
      const searchRows = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` WHERE entity_type = '${entityType}'`,
      );
      metrics[`search_index_${entityType}s`] = searchRows;
      if (searchRows !== entityCount) {
        errors.push(
          `search_index ${entityType} 行数 ${searchRows} 与 ${entityTable} ${entityCount} 不一致`,
        );
      }
      const missingIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${entity}\` e LEFT JOIN \`${search}\` s
           ON s.entity_type = '${entityType}' AND s.entity_id = e.id WHERE s.entity_id IS NULL`,
      );
      if (missingIndex > 0) errors.push(`有 ${missingIndex} 个 ${entityType} 缺少 search_index 行`);
      const orphanIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` s LEFT JOIN \`${entity}\` e ON e.id = s.entity_id
           WHERE s.entity_type = '${entityType}' AND e.id IS NULL`,
      );
      if (orphanIndex > 0) errors.push(`search_index 有 ${orphanIndex} 行 ${entityType} 悬空`);
    }

    // 区域行：全部 AreaTable 行（含子区域）都进检索表，仅校验数量与悬空
    if (includes('wowdb_zones')) {
      const zones = shadowName('wowdb_zones');
      const zoneCount = await count(`SELECT COUNT(*) AS cnt FROM \`${zones}\``);
      const searchZones = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` WHERE entity_type = 'zone'`,
      );
      metrics.search_index_zones = searchZones;
      if (searchZones !== zoneCount) {
        errors.push(`search_index zone 行数 ${searchZones} 与 wowdb_zones ${zoneCount} 不一致`);
      }
      const orphanIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` s LEFT JOIN \`${zones}\` z ON z.id = s.entity_id
           WHERE s.entity_type = 'zone' AND z.id IS NULL`,
      );
      if (orphanIndex > 0) errors.push(`search_index 有 ${orphanIndex} 行 zone 悬空`);
    }
  }

  const carryOverCounts = input.carryOverCounts;
  if (carryOverCounts) {
    for (const [table, owners] of carryOverCounts) {
      if (!includes(table) || owners.size === 0) continue;
      const ownerColumns = CARRY_OVER_TABLES[table as CarryOverTableName].ownerColumns;
      const groupColumns = ownerColumns.join(', ');
      const shadowRows = await db.query<CountRow>(
        `SELECT ${groupColumns}, COUNT(*) AS cnt FROM \`${shadowName(table)}\` GROUP BY ${groupColumns}`,
      );
      const shadowCounts = new Map(
        shadowRows.map((row) => [
          ownerColumns.map((c) => String(row[c])).join(':'),
          Number(row.cnt),
        ]),
      );
      for (const [owner, expected] of owners) {
        const actual = shadowCounts.get(owner) ?? 0;
        if (actual !== expected) {
          errors.push(
            `${table} carry-over 归属 ${owner} 行数 ${actual} 与切换前线上 ${expected} 不一致`,
          );
        }
      }
    }
  }

  return { passed: errors.length === 0, errors, warnings, metrics };
}
