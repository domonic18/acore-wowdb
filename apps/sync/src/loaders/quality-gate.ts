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
  /** Spell.dbc 行数；抽样模式或本轮未重建法术时传 null */
  readonly expectedSpells?: number | null;
  /** ItemSet.dbc 行数（扣除预期跳过的空套装 / 部件全缺套装）；抽样模式或本轮未重建时传 null */
  readonly expectedItemSets?: number | null;
  /** Achievement.dbc 行数；抽样模式或本轮未重建时传 null */
  readonly expectedAchievements?: number | null;
  /** Faction.dbc 行数；抽样模式或本轮未重建时传 null */
  readonly expectedFactions?: number | null;
  /** CharTitles.dbc 行数；抽样模式或本轮未重建时传 null */
  readonly expectedTitles?: number | null;
  /** CurrencyTypes.dbc 行数（扣除货币物品不在线上的行）；抽样模式或本轮未重建时传 null */
  readonly expectedCurrencies?: number | null;
  /** 源库 game_event 行数；抽样模式或本轮未重建时传 null */
  readonly expectedEvents?: number | null;
  /** SoundEntries.dbc 行数；抽样模式或本轮未重建时传 null */
  readonly expectedSounds?: number | null;
  /** 抽样模式：附属表可能因法术子集而为空，空表降级为告警 */
  readonly limited?: boolean;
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
    nameColumn: 'name_zh' | 'title_zh' | 'name_male_zh' | 'name' = 'name_zh',
    /** 行实体依赖线上他方表（套装部件 / 货币物品）时，抽样模式下线上表可能只是子集，空表降级为告警 */
    dependentOnLive = false,
  ): Promise<number> => {
    const shadow = shadowName(table);
    const rows = await count(`SELECT COUNT(*) AS cnt FROM \`${shadow}\``);
    const metricKey = table.replace('wowdb_', '');
    metrics[metricKey] = rows;
    if (rows === 0) {
      if (dependentOnLive && input.limited)
        warnings.push(`${table} 影子表为空（抽样模式，仅告警）`);
      else errors.push(`${table} 影子表为空`);
    }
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

  /** 空表在抽样模式下只告警：法术子集可能不含配方 / 雕文 / 天赋等附属实体 */
  const requireNonEmpty = (table: string, rows: number): void => {
    if (rows > 0) return;
    const message = `${table} 影子表为空`;
    if (input.limited) warnings.push(`${message}（抽样模式，仅告警）`);
    else errors.push(message);
  };

  /** 附属表通用检查：非空、唯一键冲突、可空外键悬空 */
  const checkKeyedTable = async (
    table: string,
    keyColumns: readonly string[],
    foreignKeys: readonly {
      readonly column: string;
      readonly target: string;
      readonly targetColumn: string;
      readonly label: string;
    }[],
  ): Promise<number> => {
    const shadow = shadowName(table);
    const rows = await count(`SELECT COUNT(*) AS cnt FROM \`${shadow}\``);
    const metricKey = table.replace('wowdb_', '');
    metrics[metricKey] = rows;
    requireNonEmpty(table, rows);
    const group = keyColumns.join(', ');
    const dupKeys = await count(
      `SELECT COUNT(*) AS cnt FROM (SELECT ${group} FROM \`${shadow}\` GROUP BY ${group} HAVING COUNT(*) > 1) d`,
    );
    metrics[`${metricKey}_duplicate_keys`] = dupKeys;
    if (dupKeys > 0) errors.push(`${table} 唯一键冲突 ${dupKeys} 组`);
    for (const fk of foreignKeys) {
      const orphans = await count(
        `SELECT COUNT(*) AS cnt FROM \`${shadow}\` t
           LEFT JOIN ${ref(fk.target)} e ON e.${fk.targetColumn} = t.${fk.column}
         WHERE t.${fk.column} IS NOT NULL AND e.${fk.targetColumn} IS NULL`,
      );
      metrics[`${metricKey}_orphans_${fk.label}`] = orphans;
      if (orphans > 0) {
        errors.push(`${table} 有 ${orphans} 行 ${fk.column} 未命中 ${fk.target}`);
      }
    }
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

  let spellCount = 0;
  if (includes('wowdb_spells')) {
    spellCount = await checkEntityTable('wowdb_spells', '法术', input.expectedSpells ?? null);
    const spells = shadowName('wowdb_spells');
    const iconRate = await rate(
      `SELECT COUNT(*) AS cnt, SUM(icon <> '') AS hits FROM \`${spells}\``,
    );
    metrics.spell_icon_rate = Number(iconRate.toFixed(6));
    if (iconRate < 0.5) {
      warnings.push(`法术图标覆盖率仅 ${(iconRate * 100).toFixed(1)}%（图标资产管线为后续迭代）`);
    }
  }

  let mountCount = 0;
  if (includes('wowdb_mounts')) {
    mountCount = await checkKeyedTable(
      'wowdb_mounts',
      ['spell_id'],
      [
        { column: 'spell_id', target: 'wowdb_spells', targetColumn: 'id', label: 'spell' },
        { column: 'item_id', target: 'wowdb_items', targetColumn: 'id', label: 'item' },
        { column: 'creature_id', target: 'wowdb_creatures', targetColumn: 'id', label: 'creature' },
      ],
    );
  }

  if (includes('wowdb_trainers')) {
    await checkKeyedTable(
      'wowdb_trainers',
      ['creature_id', 'spell_id'],
      [
        { column: 'creature_id', target: 'wowdb_creatures', targetColumn: 'id', label: 'creature' },
        { column: 'spell_id', target: 'wowdb_spells', targetColumn: 'id', label: 'spell' },
      ],
    );
  }

  if (includes('wowdb_recipes')) {
    await checkKeyedTable(
      'wowdb_recipes',
      ['spell_id'],
      [
        { column: 'spell_id', target: 'wowdb_spells', targetColumn: 'id', label: 'spell' },
        { column: 'product_item_id', target: 'wowdb_items', targetColumn: 'id', label: 'item' },
      ],
    );
  }

  if (includes('wowdb_recipe_reagents')) {
    await checkKeyedTable(
      'wowdb_recipe_reagents',
      ['reagent_item_id', 'recipe_spell_id'],
      [
        {
          column: 'recipe_spell_id',
          target: 'wowdb_recipes',
          targetColumn: 'spell_id',
          label: 'recipe',
        },
        { column: 'reagent_item_id', target: 'wowdb_items', targetColumn: 'id', label: 'item' },
      ],
    );
  }

  if (includes('wowdb_glyphs')) {
    await checkKeyedTable(
      'wowdb_glyphs',
      ['id'],
      [
        { column: 'spell_id', target: 'wowdb_spells', targetColumn: 'id', label: 'spell' },
        { column: 'item_id', target: 'wowdb_items', targetColumn: 'id', label: 'item' },
      ],
    );
  }

  if (includes('wowdb_skill_lines')) {
    await checkKeyedTable('wowdb_skill_lines', ['id'], []);
  }

  if (includes('wowdb_talent_tabs')) {
    await checkKeyedTable('wowdb_talent_tabs', ['id'], []);
  }

  if (includes('wowdb_talents')) {
    await checkKeyedTable(
      'wowdb_talents',
      ['id'],
      [{ column: 'tab_id', target: 'wowdb_talent_tabs', targetColumn: 'id', label: 'tab' }],
    );
  }

  let itemSetCount = 0;
  if (includes('wowdb_item_sets')) {
    itemSetCount = await checkEntityTable(
      'wowdb_item_sets',
      '套装',
      input.expectedItemSets ?? null,
      'name_zh',
      true,
    );
  }

  let achievementCount = 0;
  if (includes('wowdb_achievements')) {
    achievementCount = await checkEntityTable(
      'wowdb_achievements',
      '成就',
      input.expectedAchievements ?? null,
    );
  }

  if (includes('wowdb_achievement_categories')) {
    await checkKeyedTable(
      'wowdb_achievement_categories',
      ['id'],
      [
        {
          column: 'parent_id',
          target: 'wowdb_achievement_categories',
          targetColumn: 'id',
          label: 'parent',
        },
      ],
    );
  }

  if (includes('wowdb_achievement_criteria')) {
    await checkKeyedTable(
      'wowdb_achievement_criteria',
      ['id'],
      [
        {
          column: 'achievement_id',
          target: 'wowdb_achievements',
          targetColumn: 'id',
          label: 'achievement',
        },
      ],
    );
  }

  let factionCount = 0;
  if (includes('wowdb_factions')) {
    factionCount = await checkEntityTable('wowdb_factions', '阵营', input.expectedFactions ?? null);
  }

  let titleCount = 0;
  if (includes('wowdb_titles')) {
    titleCount = await checkEntityTable(
      'wowdb_titles',
      '头衔',
      input.expectedTitles ?? null,
      'name_male_zh',
    );
  }

  let currencyCount = 0;
  if (includes('wowdb_currencies')) {
    currencyCount = await checkEntityTable(
      'wowdb_currencies',
      '货币',
      input.expectedCurrencies ?? null,
      'name_zh',
      true,
    );
    const currencies = shadowName('wowdb_currencies');
    const itemOrphans = await count(
      `SELECT COUNT(*) AS cnt FROM \`${currencies}\` c LEFT JOIN ${ref('wowdb_items')} i ON i.id = c.item_id
         WHERE i.id IS NULL`,
    );
    metrics.currency_orphans_item = itemOrphans;
    if (itemOrphans > 0)
      errors.push(`wowdb_currencies 有 ${itemOrphans} 行 item_id 未命中 wowdb_items`);
  }

  let eventCount = 0;
  if (includes('wowdb_events')) {
    eventCount = await checkEntityTable('wowdb_events', '事件', input.expectedEvents ?? null);
  }

  if (includes('wowdb_sounds')) {
    await checkEntityTable('wowdb_sounds', '声音', input.expectedSounds ?? null, 'name');
  }

  if (includes('wowdb_creature_sounds')) {
    await checkKeyedTable(
      'wowdb_creature_sounds',
      ['creature_id', 'sound_id', 'activity', 'source'],
      [
        { column: 'creature_id', target: 'wowdb_creatures', targetColumn: 'id', label: 'creature' },
        { column: 'sound_id', target: 'wowdb_sounds', targetColumn: 'id', label: 'sound' },
      ],
    );
  }

  if (includes('wowdb_spell_sounds')) {
    await checkKeyedTable(
      'wowdb_spell_sounds',
      ['spell_id', 'sound_id', 'activity'],
      [
        { column: 'spell_id', target: 'wowdb_spells', targetColumn: 'id', label: 'spell' },
        { column: 'sound_id', target: 'wowdb_sounds', targetColumn: 'id', label: 'sound' },
      ],
    );
  }

  if (includes('wowdb_item_sounds')) {
    await checkKeyedTable(
      'wowdb_item_sounds',
      ['item_id', 'sound_id', 'activity'],
      [
        { column: 'item_id', target: 'wowdb_items', targetColumn: 'id', label: 'item' },
        { column: 'sound_id', target: 'wowdb_sounds', targetColumn: 'id', label: 'sound' },
      ],
    );
  }

  if (includes('wowdb_models')) {
    await checkKeyedTable('wowdb_models', ['kind', 'display_id'], []);
  }

  if (includes('wowdb_previews')) {
    await checkKeyedTable('wowdb_previews', ['entity_kind', 'entity_id', 'image_key'], []);
    const previews = shadowName('wowdb_previews');
    // entity_id 的指向随 entity_kind 变化：物品 / 生物（NPC）/ 法术
    const previewTargets: ReadonlyArray<[string, string, string]> = [
      ['item', 'wowdb_items', 'item'],
      ['npc', 'wowdb_creatures', 'creature'],
      ['spell', 'wowdb_spells', 'spell'],
    ];
    for (const [entityKind, targetTable, label] of previewTargets) {
      const orphans = await count(
        `SELECT COUNT(*) AS cnt FROM \`${previews}\` p LEFT JOIN ${ref(targetTable)} e ON e.id = p.entity_id
           WHERE p.entity_kind = '${entityKind}' AND e.id IS NULL`,
      );
      metrics[`preview_orphans_${label}`] = orphans;
      if (orphans > 0) {
        errors.push(
          `wowdb_previews 有 ${orphans} 行 ${entityKind} 的 entity_id 未命中 ${targetTable}`,
        );
      }
    }
  }

  if (includes('wowdb_spell_relations')) {
    const spellRelations = shadowName('wowdb_spell_relations');
    const relationCount = await count(`SELECT COUNT(*) AS cnt FROM \`${spellRelations}\``);
    metrics.spell_relations = relationCount;
    requireNonEmpty('wowdb_spell_relations', relationCount);
    const dupKeys = await count(
      `SELECT COUNT(*) AS cnt FROM (SELECT spell_id, relation_type, ref_id FROM \`${spellRelations}\`
         GROUP BY spell_id, relation_type, ref_id HAVING COUNT(*) > 1) d`,
    );
    if (dupKeys > 0) errors.push(`wowdb_spell_relations 唯一键冲突 ${dupKeys} 组`);
    const spellOrphans = await count(
      `SELECT COUNT(*) AS cnt FROM \`${spellRelations}\` r LEFT JOIN ${ref('wowdb_spells')} s ON s.id = r.spell_id
         WHERE s.id IS NULL`,
    );
    if (spellOrphans > 0) {
      errors.push(`wowdb_spell_relations 有 ${spellOrphans} 行 spell_id 未命中 wowdb_spells`);
    }
    // ref_id 的指向随关系类型变化：触发 / 教会指向法术，天赋指向天赋行，雕文指向雕文行，物品槽指向物品，NPC 施法指向生物
    const refTargets: ReadonlyArray<[string, string, string, string]> = [
      ["'trigger','teach'", 'wowdb_spells', 'id', 'spell'],
      ["'talent'", 'wowdb_talents', 'id', 'talent'],
      ["'glyph'", 'wowdb_glyphs', 'id', 'glyph'],
      ["'item_trigger','item_teach'", 'wowdb_items', 'id', 'item'],
      ["'npc_cast'", 'wowdb_creatures', 'id', 'creature'],
    ];
    for (const [types, targetTable, targetColumn, label] of refTargets) {
      const orphans = await count(
        `SELECT COUNT(*) AS cnt FROM \`${spellRelations}\` r LEFT JOIN ${ref(targetTable)} t ON t.${targetColumn} = r.ref_id
           WHERE r.relation_type IN (${types}) AND t.${targetColumn} IS NULL`,
      );
      metrics[`spell_relation_orphans_${label}`] = orphans;
      if (orphans > 0) {
        errors.push(`wowdb_spell_relations 有 ${orphans} 行 ref_id 未命中 ${targetTable}`);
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
      ['spell', 'wowdb_spells', spellCount],
      ['item_set', 'wowdb_item_sets', itemSetCount],
      ['achievement', 'wowdb_achievements', achievementCount],
      ['faction', 'wowdb_factions', factionCount],
      ['title', 'wowdb_titles', titleCount],
      ['currency', 'wowdb_currencies', currencyCount],
      ['event', 'wowdb_events', eventCount],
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

    // 坐骑检索行以 spell_id 为键，与 wowdb_mounts 主键对齐（不能用通用的 e.id 循环）
    if (includes('wowdb_mounts')) {
      const mounts = shadowName('wowdb_mounts');
      const searchMounts = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` WHERE entity_type = 'mount'`,
      );
      metrics.search_index_mounts = searchMounts;
      if (searchMounts !== mountCount) {
        errors.push(`search_index mount 行数 ${searchMounts} 与 wowdb_mounts ${mountCount} 不一致`);
      }
      const missingIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${mounts}\` m LEFT JOIN \`${search}\` s
           ON s.entity_type = 'mount' AND s.entity_id = m.spell_id WHERE s.entity_id IS NULL`,
      );
      if (missingIndex > 0) errors.push(`有 ${missingIndex} 个坐骑缺少 search_index 行`);
      const orphanIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` s LEFT JOIN \`${mounts}\` m ON m.spell_id = s.entity_id
           WHERE s.entity_type = 'mount' AND m.spell_id IS NULL`,
      );
      if (orphanIndex > 0) errors.push(`search_index 有 ${orphanIndex} 行 mount 悬空`);
    }

    // 专业检索行由字典管道按线上 wowdb_skill_lines 逐行生成（本轮重建专业表时不核对，行由下一轮字典管道刷新）
    if (includes('wowdb_item_sets') && !includes('wowdb_skill_lines')) {
      const skillLines = '`wowdb_skill_lines`';
      const skillLineCount = await count(`SELECT COUNT(*) AS cnt FROM ${skillLines}`);
      const searchSkills = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` WHERE entity_type = 'skill'`,
      );
      metrics.search_index_skills = searchSkills;
      if (searchSkills !== skillLineCount) {
        errors.push(
          `search_index skill 行数 ${searchSkills} 与 wowdb_skill_lines ${skillLineCount} 不一致`,
        );
      }
      const missingIndex = await count(
        `SELECT COUNT(*) AS cnt FROM ${skillLines} e LEFT JOIN \`${search}\` s
           ON s.entity_type = 'skill' AND s.entity_id = e.id WHERE s.entity_id IS NULL`,
      );
      if (missingIndex > 0) errors.push(`有 ${missingIndex} 个专业缺少 search_index 行`);
      const orphanIndex = await count(
        `SELECT COUNT(*) AS cnt FROM \`${search}\` s LEFT JOIN ${skillLines} e ON e.id = s.entity_id
           WHERE s.entity_type = 'skill' AND e.id IS NULL`,
      );
      if (orphanIndex > 0) errors.push(`search_index 有 ${orphanIndex} 行 skill 悬空`);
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
