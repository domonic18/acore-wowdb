import { VERSION_KEY_SUFFIX } from '@acore-wowdb/shared';

import { MIN_SOURCE_RATIO } from './quality-gate.js';
import { SHADOW_NEXT_SUFFIX, SHADOW_RESIDUAL_TABLE_REGEX } from './scope.js';
import type { WowDbClient } from './target-db.js';

export interface VerifyCheck {
  readonly name: string;
  readonly ok: boolean;
  readonly detail: string;
}

/** 源库只读查询子集（WorldDbClient 结构满足该接口；verify 不反向依赖 extractors 类型） */
export interface VerifySourceDb {
  query<T extends object>(sql: string, params?: readonly unknown[]): Promise<T[]>;
}

export interface VerifyRedis {
  /** Redis 版本键前缀（键 = prefix + VERSION_KEY_SUFFIX） */
  readonly prefix: string;
  readonly get: (key: string) => Promise<string | null>;
}

/**
 * `verify` 子命令的全部 SQL 与逐条校验：派生库 / sync_runs / 残留影子对象 / 源库全量比例 / Redis 版本键一致。
 * 只读、不改任何状态；返回 checks 由调用方决定输出与退出码。
 */
export async function runVerify(
  wowDb: WowDbClient,
  sourceDb: VerifySourceDb,
  spellSourceCount: number,
  redis?: VerifyRedis,
): Promise<readonly VerifyCheck[]> {
  const checks: VerifyCheck[] = [];

  const [run] = await wowDb.query<{ sync_version: string; status: string; finished_at: Date }>(
    `SELECT sync_version, status, finished_at FROM wowdb_sys_sync_runs
      WHERE status = 'succeeded' ORDER BY id DESC LIMIT 1`,
  );
  checks.push({
    name: '存在 succeeded 的 sync_run',
    ok: Boolean(run),
    detail: run ? `${run.sync_version} @ ${run.finished_at.toISOString()}` : '无记录',
  });

  // 切表事务会把 LIKE 复制出的 __next 默认索引名 / identity 序列名改回原名，这里确认没漏
  const residual = await wowDb.query<{ name: string }>(
    `SELECT tablename AS name FROM pg_tables
       WHERE schemaname = current_schema() AND tablename ~ $1
     UNION ALL
     SELECT indexname AS name FROM pg_indexes
       WHERE schemaname = current_schema() AND indexname ~ $2
     UNION ALL
     SELECT sequencename AS name FROM pg_sequences
       WHERE schemaname = current_schema() AND sequencename ~ $2`,
    [SHADOW_RESIDUAL_TABLE_REGEX, SHADOW_NEXT_SUFFIX],
  );
  checks.push({
    name: '无残留影子表 / 索引 / 序列',
    ok: residual.length === 0,
    detail: residual.length === 0 ? '无' : residual.map((row) => row.name).join(', '),
  });

  const [counts] = await wowDb.query<{
    items: number;
    search_items: number;
    sources: number;
    loot: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM wowdb_items) AS items,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'item') AS search_items,
       (SELECT COUNT(*) FROM wowdb_item_sources) AS sources,
       (SELECT COUNT(*) FROM wowdb_loot_index) AS loot`,
  );
  checks.push({
    name: 'search_index 物品行数 == wowdb_items',
    ok: Number(counts?.items) === Number(counts?.search_items),
    detail: `items=${counts?.items} search=${counts?.search_items} sources=${counts?.sources} loot_index=${counts?.loot}`,
  });

  const [sourceCount] = await sourceDb.query<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM item_template',
  );
  const sourceItems = Number(sourceCount?.cnt ?? 0);
  const ratio = sourceItems > 0 ? Number(counts?.items ?? 0) / sourceItems : 0;
  checks.push({
    name: 'wowdb_items ≥ 源库 item_template × 98%',
    ok: ratio >= MIN_SOURCE_RATIO,
    detail: `wowdb=${counts?.items} source=${sourceItems} ratio=${ratio.toFixed(4)}`,
  });

  const [npcCounts] = await wowDb.query<{
    creatures: number;
    search_npcs: number;
    spawns: number;
    creature_loot: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM wowdb_creatures) AS creatures,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'npc') AS search_npcs,
       (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'creature') AS spawns,
       (SELECT COUNT(*) FROM wowdb_loot_index WHERE loot_type = 'creature') AS creature_loot`,
  );
  checks.push({
    name: 'search_index NPC 行数 == wowdb_creatures',
    ok: Number(npcCounts?.creatures) === Number(npcCounts?.search_npcs),
    detail: `creatures=${npcCounts?.creatures} search=${npcCounts?.search_npcs} spawns=${npcCounts?.spawns}`,
  });

  const [sourceCreatureCount] = await sourceDb.query<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM creature_template',
  );
  const sourceCreatures = Number(sourceCreatureCount?.cnt ?? 0);
  const creatureRatio =
    sourceCreatures > 0 ? Number(npcCounts?.creatures ?? 0) / sourceCreatures : 0;
  checks.push({
    name: 'wowdb_creatures ≥ 源库 creature_template × 98%',
    ok: creatureRatio >= MIN_SOURCE_RATIO,
    detail: `wowdb=${npcCounts?.creatures} source=${sourceCreatures} ratio=${creatureRatio.toFixed(4)}`,
  });

  checks.push({
    name: 'wowdb_loot_index 存在 creature 掉落行（NPC 掉落跨实体依赖）',
    ok: Number(npcCounts?.creature_loot ?? 0) > 0,
    detail: `creature_loot=${npcCounts?.creature_loot}`,
  });

  const [worldCounts] = await wowDb.query<{
    zones: number;
    search_zones: number;
    objects: number;
    search_objects: number;
    object_spawns: number;
    gameobject_loot: number;
    vendors: number;
    vendor_sources: number;
    side_alliance: number;
    side_horde: number;
    quests: number;
    search_quests: number;
    quest_relations: number;
    quest_sources: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM wowdb_zones) AS zones,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'zone') AS search_zones,
       (SELECT COUNT(*) FROM wowdb_objects) AS objects,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'object') AS search_objects,
       (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'gameobject') AS object_spawns,
       (SELECT COUNT(*) FROM wowdb_loot_index WHERE loot_type = 'gameobject') AS gameobject_loot,
       (SELECT COUNT(*) FROM wowdb_vendors) AS vendors,
       (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'vendor') AS vendor_sources,
       (SELECT COUNT(*) FROM wowdb_creatures WHERE side = 1) AS side_alliance,
       (SELECT COUNT(*) FROM wowdb_creatures WHERE side = 2) AS side_horde,
       (SELECT COUNT(*) FROM wowdb_quests) AS quests,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'quest') AS search_quests,
       (SELECT COUNT(*) FROM wowdb_quest_relations) AS quest_relations,
       (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'quest') AS quest_sources`,
  );
  checks.push({
    name: 'search_index 区域 / 物体行数 == wowdb_zones / wowdb_objects',
    ok:
      Number(worldCounts?.zones) === Number(worldCounts?.search_zones) &&
      Number(worldCounts?.objects) === Number(worldCounts?.search_objects),
    detail: `zones=${worldCounts?.zones} search=${worldCounts?.search_zones} objects=${worldCounts?.objects} search=${worldCounts?.search_objects}`,
  });

  const [sourceCounts] = await sourceDb.query<{
    objects: number;
    vendors: number;
    quests: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM gameobject_template) AS objects,
       (SELECT COUNT(*) FROM npc_vendor) AS vendors,
       (SELECT COUNT(*) FROM quest_template) AS quests`,
  );
  const objectRatio =
    Number(sourceCounts?.objects ?? 0) > 0
      ? Number(worldCounts?.objects ?? 0) / Number(sourceCounts?.objects ?? 0)
      : 0;
  checks.push({
    name: 'wowdb_objects ≥ 源库 gameobject_template × 98%',
    ok: objectRatio >= MIN_SOURCE_RATIO,
    detail: `wowdb=${worldCounts?.objects} source=${sourceCounts?.objects} ratio=${objectRatio.toFixed(4)}`,
  });
  const vendorRatio =
    Number(sourceCounts?.vendors ?? 0) > 0
      ? Number(worldCounts?.vendors ?? 0) / Number(sourceCounts?.vendors ?? 0)
      : 0;
  checks.push({
    name: 'wowdb_vendors ≥ 源库 npc_vendor × 98%',
    ok: vendorRatio >= MIN_SOURCE_RATIO,
    detail: `wowdb=${worldCounts?.vendors} source=${sourceCounts?.vendors} ratio=${vendorRatio.toFixed(4)} vendor_sources=${worldCounts?.vendor_sources}`,
  });

  checks.push({
    name: 'wowdb_creatures 阵营归属已推导（side 联盟 / 部落均非零）',
    ok: Number(worldCounts?.side_alliance ?? 0) > 0 && Number(worldCounts?.side_horde ?? 0) > 0,
    detail: `alliance=${worldCounts?.side_alliance} horde=${worldCounts?.side_horde}`,
  });

  checks.push({
    name: 'wowdb_spawns 存在 gameobject 刷新点且 loot_index 存在 gameobject 掉落行',
    ok:
      Number(worldCounts?.object_spawns ?? 0) > 0 && Number(worldCounts?.gameobject_loot ?? 0) > 0,
    detail: `object_spawns=${worldCounts?.object_spawns} gameobject_loot=${worldCounts?.gameobject_loot}`,
  });

  checks.push({
    name: 'search_index 任务行数 == wowdb_quests',
    ok: Number(worldCounts?.quests) === Number(worldCounts?.search_quests),
    detail: `quests=${worldCounts?.quests} search=${worldCounts?.search_quests} relations=${worldCounts?.quest_relations} quest_sources=${worldCounts?.quest_sources}`,
  });

  const questRatio =
    Number(sourceCounts?.quests ?? 0) > 0
      ? Number(worldCounts?.quests ?? 0) / Number(sourceCounts?.quests ?? 0)
      : 0;
  checks.push({
    name: 'wowdb_quests ≥ 源库 quest_template × 98%',
    ok: questRatio >= MIN_SOURCE_RATIO,
    detail: `wowdb=${worldCounts?.quests} source=${sourceCounts?.quests} ratio=${questRatio.toFixed(4)}`,
  });

  checks.push({
    name: 'wowdb_quest_relations 与 quest 来源行非空',
    ok:
      Number(worldCounts?.quest_relations ?? 0) > 0 && Number(worldCounts?.quest_sources ?? 0) > 0,
    detail: `relations=${worldCounts?.quest_relations} quest_sources=${worldCounts?.quest_sources}`,
  });

  const [spellCounts] = await wowDb.query<{
    spells: number;
    search_spells: number;
    mounts: number;
    search_mounts: number;
    trainers: number;
    recipes: number;
    relations: number;
    craft_sources: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM wowdb_spells) AS spells,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'spell') AS search_spells,
       (SELECT COUNT(*) FROM wowdb_mounts) AS mounts,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'mount') AS search_mounts,
       (SELECT COUNT(*) FROM wowdb_trainers) AS trainers,
       (SELECT COUNT(*) FROM wowdb_recipes) AS recipes,
       (SELECT COUNT(*) FROM wowdb_spell_relations) AS relations,
       (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'craft') AS craft_sources`,
  );
  checks.push({
    name: 'search_index 法术 / 坐骑行数 == wowdb_spells / wowdb_mounts',
    ok:
      Number(spellCounts?.spells) === Number(spellCounts?.search_spells) &&
      Number(spellCounts?.mounts) === Number(spellCounts?.search_mounts),
    detail: `spells=${spellCounts?.spells} search=${spellCounts?.search_spells} mounts=${spellCounts?.mounts} search=${spellCounts?.search_mounts}`,
  });

  const spellRatio = spellSourceCount > 0 ? Number(spellCounts?.spells ?? 0) / spellSourceCount : 0;
  checks.push({
    name: 'wowdb_spells ≥ Spell.dbc × 98%',
    ok: spellRatio >= MIN_SOURCE_RATIO,
    detail: `wowdb=${spellCounts?.spells} source=${spellSourceCount} ratio=${spellRatio.toFixed(4)}`,
  });

  checks.push({
    name: '法术附属表（训练师 / 配方 / 关系 / craft 来源）非空',
    ok:
      Number(spellCounts?.trainers ?? 0) > 0 &&
      Number(spellCounts?.recipes ?? 0) > 0 &&
      Number(spellCounts?.relations ?? 0) > 0 &&
      Number(spellCounts?.craft_sources ?? 0) > 0,
    detail: `trainers=${spellCounts?.trainers} recipes=${spellCounts?.recipes} relations=${spellCounts?.relations} craft_sources=${spellCounts?.craft_sources}`,
  });

  const [dictCounts] = await wowDb.query<{
    item_sets: number;
    item_enchants: number;
    search_item_sets: number;
    achievements: number;
    search_achievements: number;
    factions: number;
    search_factions: number;
    titles: number;
    currencies: number;
    events: number;
    skill_lines: number;
    search_skills: number;
    achievement_criteria: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM wowdb_item_sets) AS item_sets,
       (SELECT COUNT(*) FROM wowdb_item_enchants) AS item_enchants,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'item_set') AS search_item_sets,
       (SELECT COUNT(*) FROM wowdb_achievements) AS achievements,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'achievement') AS search_achievements,
       (SELECT COUNT(*) FROM wowdb_factions) AS factions,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'faction') AS search_factions,
       (SELECT COUNT(*) FROM wowdb_titles) AS titles,
       (SELECT COUNT(*) FROM wowdb_currencies) AS currencies,
       (SELECT COUNT(*) FROM wowdb_events) AS events,
       (SELECT COUNT(*) FROM wowdb_skill_lines) AS skill_lines,
       (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'skill') AS search_skills,
       (SELECT COUNT(*) FROM wowdb_achievement_criteria) AS achievement_criteria`,
  );
  checks.push({
    name: 'search_index 套装 / 成就 / 阵营 / 专业行数 == 对应字典表',
    ok:
      Number(dictCounts?.item_sets) === Number(dictCounts?.search_item_sets) &&
      Number(dictCounts?.achievements) === Number(dictCounts?.search_achievements) &&
      Number(dictCounts?.factions) === Number(dictCounts?.search_factions) &&
      Number(dictCounts?.skill_lines) === Number(dictCounts?.search_skills),
    detail: `item_sets=${dictCounts?.item_sets} search=${dictCounts?.search_item_sets} achievements=${dictCounts?.achievements} search=${dictCounts?.search_achievements} factions=${dictCounts?.factions} search=${dictCounts?.search_factions} skill_lines=${dictCounts?.skill_lines} search=${dictCounts?.search_skills}`,
  });

  const [gameEventCount] = await sourceDb.query<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM game_event',
  );
  checks.push({
    name: '字典表（头衔 / 货币 / 事件 / 成就标准 / 物品附魔）非空且 wowdb_events ≥ 源库 game_event × 98%',
    ok:
      Number(dictCounts?.titles ?? 0) > 0 &&
      Number(dictCounts?.currencies ?? 0) > 0 &&
      Number(dictCounts?.achievement_criteria ?? 0) > 0 &&
      Number(dictCounts?.item_enchants ?? 0) > 0 &&
      Number(dictCounts?.events ?? 0) >= Number(gameEventCount?.cnt ?? 0) * MIN_SOURCE_RATIO,
    detail: `titles=${dictCounts?.titles} currencies=${dictCounts?.currencies} events=${dictCounts?.events} source_events=${gameEventCount?.cnt} criteria=${dictCounts?.achievement_criteria} item_enchants=${dictCounts?.item_enchants}`,
  });

  const [modelCounts] = await wowDb.query<{
    models: number;
    item_models: number;
    creature_models: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM wowdb_models) AS models,
       (SELECT COUNT(*) FROM wowdb_models WHERE kind = 'item') AS item_models,
       (SELECT COUNT(*) FROM wowdb_models WHERE kind = 'creature') AS creature_models`,
  );
  checks.push({
    name: 'wowdb_models 物品 / 生物模型均非空',
    ok: Number(modelCounts?.item_models ?? 0) > 0 && Number(modelCounts?.creature_models ?? 0) > 0,
    detail: `models=${modelCounts?.models} item=${modelCounts?.item_models} creature=${modelCounts?.creature_models}`,
  });

  const [previewCounts] = await wowDb.query<{
    previews: number;
    preview_entities: number;
    item_previews: number;
    npc_previews: number;
    spell_previews: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM wowdb_previews) AS previews,
       (SELECT COUNT(DISTINCT CONCAT(entity_kind, ':', entity_id)) FROM wowdb_previews) AS preview_entities,
       (SELECT COUNT(*) FROM wowdb_previews WHERE entity_kind = 'item') AS item_previews,
       (SELECT COUNT(*) FROM wowdb_previews WHERE entity_kind = 'npc') AS npc_previews,
       (SELECT COUNT(*) FROM wowdb_previews WHERE entity_kind = 'spell') AS spell_previews`,
  );
  checks.push({
    name: 'wowdb_previews 物品 / NPC / 法术预览图均非空',
    ok:
      Number(previewCounts?.item_previews ?? 0) > 0 &&
      Number(previewCounts?.npc_previews ?? 0) > 0 &&
      Number(previewCounts?.spell_previews ?? 0) > 0,
    detail: `previews=${previewCounts?.previews} entities=${previewCounts?.preview_entities} item=${previewCounts?.item_previews} npc=${previewCounts?.npc_previews} spell=${previewCounts?.spell_previews}`,
  });

  if (redis && run) {
    const version = await redis.get(`${redis.prefix}${VERSION_KEY_SUFFIX}`);
    checks.push({
      name: 'Redis 版本键 == 最近成功的 sync_version',
      ok: version === run.sync_version,
      detail: `prefix=${redis.prefix} redis=${version ?? 'nil'} db=${run.sync_version}`,
    });
  }

  return checks;
}
