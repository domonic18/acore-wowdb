import type { Database } from './schema.js';

/**
 * 参与原子 RENAME TABLE 切换的 39 张业务表（权威清单）。
 * 同步器建影子表、切换与质量守卫都必须以本清单为准，杜绝漏表或误覆盖控制表。
 */
export const CONTENT_TABLES = [
  // A. 核心实体宽表（15）
  'wowdb_items',
  'wowdb_creatures',
  'wowdb_quests',
  'wowdb_spells',
  'wowdb_objects',
  'wowdb_achievements',
  'wowdb_achievement_criteria',
  'wowdb_achievement_categories',
  'wowdb_zones',
  'wowdb_factions',
  'wowdb_item_sets',
  'wowdb_mounts',
  'wowdb_titles',
  'wowdb_currencies',
  'wowdb_events',
  // B. 字典与动态 Tooltip 辅助表（8）
  'wowdb_talents',
  'wowdb_talent_tabs',
  'wowdb_glyphs',
  'wowdb_skill_lines',
  'wowdb_item_extended_costs',
  'wowdb_item_enchants',
  'wowdb_item_random_enchants',
  'wowdb_scaling_stats',
  // C. 预计算关联与反查表（9）
  'wowdb_loot_index',
  'wowdb_item_sources',
  'wowdb_spawns',
  'wowdb_quest_relations',
  'wowdb_vendors',
  'wowdb_trainers',
  'wowdb_recipes',
  'wowdb_recipe_reagents',
  'wowdb_spell_relations',
  // D. 声音与音效表（4）
  'wowdb_sounds',
  'wowdb_creature_sounds',
  'wowdb_spell_sounds',
  'wowdb_item_sounds',
  // E. 3D 模型表（1）
  'wowdb_models',
  // F. 生态预览图表（1）
  'wowdb_previews',
  // G. 全站统一检索表（1）
  'wowdb_search_index',
] as const satisfies readonly (keyof Database)[];

export type ContentTable = (typeof CONTENT_TABLES)[number];

/** 独立持久维护、绝不参与切表的 3 张系统控制表 */
export const SYS_TABLES = [
  'wowdb_sys_sync_runs',
  'wowdb_sys_mcp_tokens',
  'wowdb_sys_mcp_audit',
] as const satisfies readonly (keyof Database)[];

export type SysTable = (typeof SYS_TABLES)[number];

export const ALL_TABLES = [...CONTENT_TABLES, ...SYS_TABLES] as const;

export function isContentTable(name: string): name is ContentTable {
  return (CONTENT_TABLES as readonly string[]).includes(name);
}

export function isSysTable(name: string): name is SysTable {
  return (SYS_TABLES as readonly string[]).includes(name);
}

/** 影子表名：同步器先写 `__next` 再单语句原子 RENAME 切换 */
export function shadowTableName(table: ContentTable): string {
  return `${table}__next`;
}
