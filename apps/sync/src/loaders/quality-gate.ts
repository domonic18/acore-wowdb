import type { WowDbClient } from './target-db.js';
import { shadowName } from './scope.js';

export interface QualityGateInput {
  readonly tables: readonly string[];
  /** 源库 item_template 行数；抽样模式（limited）或本轮未重建物品时传 null 跳过行数比对 */
  readonly expectedItems: number | null;
  /** 源库 creature_template 行数；抽样模式或本轮未重建 NPC 时传 null 跳过行数比对 */
  readonly expectedCreatures: number | null;
  /** 切换前线上检索表中「本次不重建」类型的行数，用于校验 carry-over 未丢失 */
  readonly carryOverCounts?: ReadonlyMap<string, number>;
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

interface CountRow {
  cnt: number;
  hits?: number;
  entity_type?: string;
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

  const items = shadowName('wowdb_items');
  const creatures = shadowName('wowdb_creatures');
  const spawns = shadowName('wowdb_spawns');
  const search = shadowName('wowdb_search_index');

  let itemCount = 0;
  if (includes('wowdb_items')) {
    itemCount = await count(`SELECT COUNT(*) AS cnt FROM \`${items}\``);
    metrics.items = itemCount;
    if (itemCount === 0) {
      errors.push('wowdb_items 影子表为空');
    }
    if (input.expectedItems !== null && itemCount < input.expectedItems * 0.98) {
      errors.push(`物品行数 ${itemCount} 低于源库 ${input.expectedItems} 的 98%`);
    }

    const nameZhRate = await rate(
      `SELECT COUNT(*) AS cnt, SUM(name_zh <> '') AS hits FROM \`${items}\``,
    );
    metrics.name_zh_rate = Number(nameZhRate.toFixed(6));
    if (nameZhRate < MIN_NAME_ZH_RATE) {
      errors.push(
        `name_zh 非空率 ${nameZhRate.toFixed(4)} 低于 ${(MIN_NAME_ZH_RATE * 100).toFixed(1)}%`,
      );
    }

    const iconRate = await rate(
      `SELECT COUNT(*) AS cnt, SUM(icon <> '') AS hits FROM \`${items}\``,
    );
    metrics.icon_rate = Number(iconRate.toFixed(6));
    if (iconRate < 0.5) {
      warnings.push(`图标覆盖率仅 ${(iconRate * 100).toFixed(1)}%（图标资产管线为后续迭代）`);
    }

    const duplicateIds = await count(
      `SELECT COUNT(*) AS cnt FROM (SELECT id FROM \`${items}\` GROUP BY id HAVING COUNT(*) > 1) d`,
    );
    metrics.duplicate_ids = duplicateIds;
    if (duplicateIds > 0) {
      errors.push(`wowdb_items 主键重复 ${duplicateIds} 个`);
    }
  }

  let creatureCount = 0;
  if (includes('wowdb_creatures')) {
    creatureCount = await count(`SELECT COUNT(*) AS cnt FROM \`${creatures}\``);
    metrics.creatures = creatureCount;
    if (creatureCount === 0) {
      errors.push('wowdb_creatures 影子表为空');
    }
    if (input.expectedCreatures !== null && creatureCount < input.expectedCreatures * 0.98) {
      errors.push(`NPC 行数 ${creatureCount} 低于源库 ${input.expectedCreatures} 的 98%`);
    }

    const nameZhRate = await rate(
      `SELECT COUNT(*) AS cnt, SUM(name_zh <> '') AS hits FROM \`${creatures}\``,
    );
    metrics.creature_name_zh_rate = Number(nameZhRate.toFixed(6));
    if (nameZhRate < MIN_NAME_ZH_RATE) {
      errors.push(
        `NPC name_zh 非空率 ${nameZhRate.toFixed(4)} 低于 ${(MIN_NAME_ZH_RATE * 100).toFixed(1)}%`,
      );
    }

    // 本服 PortraitTextureName / 家族 IconFile 合计仅覆盖约 5% 的模板，属数据事实而非同步缺陷
    const iconRate = await rate(
      `SELECT COUNT(*) AS cnt, SUM(icon <> '') AS hits FROM \`${creatures}\``,
    );
    metrics.creature_icon_rate = Number(iconRate.toFixed(6));
    if (iconRate < 0.5) {
      warnings.push(`NPC 图标覆盖率仅 ${(iconRate * 100).toFixed(1)}%（DBC 头像数据本身稀疏）`);
    }

    const duplicateIds = await count(
      `SELECT COUNT(*) AS cnt FROM (SELECT id FROM \`${creatures}\` GROUP BY id HAVING COUNT(*) > 1) d`,
    );
    metrics.creature_duplicate_ids = duplicateIds;
    if (duplicateIds > 0) {
      errors.push(`wowdb_creatures 主键重复 ${duplicateIds} 个`);
    }
  }

  if (includes('wowdb_spawns')) {
    const spawnCount = await count(`SELECT COUNT(*) AS cnt FROM \`${spawns}\``);
    metrics.spawns = spawnCount;
    if (spawnCount === 0) {
      errors.push('wowdb_spawns 影子表为空');
    }

    if (includes('wowdb_creatures')) {
      const orphans = await count(
        `SELECT COUNT(*) AS cnt FROM \`${spawns}\` s LEFT JOIN \`${creatures}\` c ON c.id = s.entity_id
           WHERE s.entity_type = 'creature' AND c.id IS NULL`,
      );
      metrics.spawn_orphans = orphans;
      if (orphans > 0) {
        errors.push(`wowdb_spawns 有 ${orphans} 行 entity_id 未命中 wowdb_creatures`);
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

  if (includes('wowdb_loot_index') && includes('wowdb_items')) {
    const loot = shadowName('wowdb_loot_index');
    metrics.loot_index = await count(`SELECT COUNT(*) AS cnt FROM \`${loot}\``);
    const badChance = await count(
      `SELECT COUNT(*) AS cnt FROM \`${loot}\` WHERE drop_chance < 0 OR drop_chance > 100`,
    );
    if (badChance > 0) errors.push(`wowdb_loot_index 有 ${badChance} 行 drop_chance 越界`);
    const orphans = await count(
      `SELECT COUNT(*) AS cnt FROM \`${loot}\` l LEFT JOIN \`${items}\` i ON i.id = l.item_id WHERE i.id IS NULL`,
    );
    if (orphans > 0) errors.push(`wowdb_loot_index 有 ${orphans} 行 item_id 未命中 wowdb_items`);
  }

  if (includes('wowdb_item_sources') && includes('wowdb_items')) {
    const sources = shadowName('wowdb_item_sources');
    metrics.item_sources = await count(`SELECT COUNT(*) AS cnt FROM \`${sources}\``);
    const badChance = await count(
      `SELECT COUNT(*) AS cnt FROM \`${sources}\` WHERE drop_chance < 0 OR drop_chance > 100`,
    );
    if (badChance > 0) errors.push(`wowdb_item_sources 有 ${badChance} 行 drop_chance 越界`);
    const orphans = await count(
      `SELECT COUNT(*) AS cnt FROM \`${sources}\` s LEFT JOIN \`${items}\` i ON i.id = s.item_id WHERE i.id IS NULL`,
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

  if (includes('wowdb_search_index')) {
    if (includes('wowdb_items')) {
      const searchItems = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` WHERE entity_type = 'item'`,
      );
      metrics.search_index_items = searchItems;
      if (searchItems !== itemCount) {
        errors.push(`search_index 物品行数 ${searchItems} 与 wowdb_items ${itemCount} 不一致`);
      }
      const missingIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${items}\` i LEFT JOIN \`${search}\` s
           ON s.entity_type = 'item' AND s.entity_id = i.id WHERE s.entity_id IS NULL`,
      );
      if (missingIndex > 0) errors.push(`有 ${missingIndex} 个物品缺少 search_index 行`);
      const orphanIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` s LEFT JOIN \`${items}\` i ON i.id = s.entity_id
           WHERE s.entity_type = 'item' AND i.id IS NULL`,
      );
      if (orphanIndex > 0) errors.push(`search_index 有 ${orphanIndex} 行悬空（无对应物品）`);
    }

    if (includes('wowdb_creatures')) {
      const searchNpcs = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` WHERE entity_type = 'npc'`,
      );
      metrics.search_index_npcs = searchNpcs;
      if (searchNpcs !== creatureCount) {
        errors.push(
          `search_index NPC 行数 ${searchNpcs} 与 wowdb_creatures ${creatureCount} 不一致`,
        );
      }
      const missingIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${creatures}\` c LEFT JOIN \`${search}\` s
           ON s.entity_type = 'npc' AND s.entity_id = c.id WHERE s.entity_id IS NULL`,
      );
      if (missingIndex > 0) errors.push(`有 ${missingIndex} 个 NPC 缺少 search_index 行`);
      const orphanIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` s LEFT JOIN \`${creatures}\` c ON c.id = s.entity_id
           WHERE s.entity_type = 'npc' AND c.id IS NULL`,
      );
      if (orphanIndex > 0) errors.push(`search_index 有 ${orphanIndex} 行 NPC 悬空`);
    }

    const carryOverCounts = input.carryOverCounts;
    if (carryOverCounts && carryOverCounts.size > 0) {
      const shadowRows = await db.query<CountRow>(
        `SELECT entity_type, COUNT(*) AS cnt FROM \`${search}\` GROUP BY entity_type`,
      );
      const shadowCounts = new Map(
        shadowRows.map((row) => [row.entity_type ?? '', Number(row.cnt)]),
      );
      for (const [entityType, expected] of carryOverCounts) {
        const actual = shadowCounts.get(entityType) ?? 0;
        if (actual !== expected) {
          errors.push(
            `search_index carry-over 类型 ${entityType} 行数 ${actual} 与切换前线上 ${expected} 不一致`,
          );
        }
      }
    }
  }

  return { passed: errors.length === 0, errors, warnings, metrics };
}
