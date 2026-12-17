import type { Generated } from 'kysely';

/**
 * 派生库 41 张表的 Kysely 强类型定义（38 张 wowdb_* 业务表 + 3 张 wowdb_sys_* 控制表）。
 * 与 migrations/*.sql 一一对应；字段命名严格 snake_case，主键统一 id（天然法术标识用 spell_id）。
 *
 * 类型映射约定（连接池须开启 `decimalNumbers: true`）：
 *   DECIMAL / FLOAT → number；JSON → JsonValue；DATETIME(3) → Date；TINYINT(1) → number；
 *   AUTO_INCREMENT → Generated<number>；可空列显式 `| null`。
 */

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** JSON 列（可为 NULL） */
type Json = JsonValue | null;

// ============================================================
// A. 核心实体宽表（14）
// ============================================================

export interface ItemsTable {
  id: number;
  name_zh: string;
  name_en: string;
  description_zh: string | null;
  description_en: string | null;
  icon: string;
  display_id: number;
  quality: number;
  item_class: number;
  item_subclass: number;
  inventory_type: number;
  item_level: number;
  required_level: number;
  bonding: number;
  allowable_class_mask: number;
  allowable_race_mask: number;
  item_set_id: number | null;
  source_mask: number;
  armor: number;
  dps: number | null;
  delay: number;
  stat_str: number;
  stat_agi: number;
  stat_sta: number;
  stat_int: number;
  stat_spi: number;
  stat_sp: number;
  stat_ap: number;
  stat_crit: number;
  stat_haste: number;
  stat_hit: number;
  stat_arp: number;
  stat_resil: number;
  cu_flags: number;
  detail_json: Json;
}

export interface CreaturesTable {
  id: number;
  name_zh: string;
  name_en: string;
  sub_name_zh: string;
  sub_name_en: string;
  icon: string;
  display_id: number | null;
  min_level: number;
  max_level: number;
  rank_type: number;
  creature_type: number;
  family_id: number;
  faction_id: number;
  /** 0 中立 / 1 联盟 / 2 部落 / 3 双方（FactionTemplate.dbc 掩码推导） */
  side: number;
  npc_flags: number;
  zone_id: number | null;
  base_creature_id: number | null;
  difficulty_ids_json: Json;
  is_boss: number;
  cu_flags: number;
  detail_json: Json;
}

export interface QuestsTable {
  id: number;
  title_zh: string;
  title_en: string;
  zone_or_sort: number;
  zone_id: number | null;
  quest_level: number;
  min_level: number;
  quest_type: number;
  side: number;
  quest_flags: number;
  is_daily: number;
  is_repeatable: number;
  exclusive_group: number;
  reward_xp: number;
  reward_money: number;
  cu_flags: number;
  detail_json: Json;
}

export interface SpellsTable {
  id: number;
  name_zh: string;
  name_en: string;
  rank_zh: string;
  description_raw_zh: string | null;
  description_parsed_zh: string | null;
  aura_parsed_zh: string | null;
  icon: string;
  category_type: number;
  school_mask: number;
  mechanic: number;
  dispel_type: number;
  spell_level: number;
  class_mask: number;
  skill_line_id: number;
  cast_time_ms: number;
  cooldown_ms: number;
  duration_ms: number;
  range_max: number | null;
  is_mount: number;
  cu_flags: number;
  detail_json: Json;
}

export interface ObjectsTable {
  id: number;
  name_zh: string;
  name_en: string;
  object_type: number;
  display_id: number;
  req_skill_id: number;
  req_skill_value: number;
  zone_id: number | null;
  cu_flags: number;
  detail_json: Json;
}

export interface AchievementsTable {
  id: number;
  name_zh: string;
  name_en: string;
  description_zh: string | null;
  category_id: number;
  parent_category_id: number | null;
  points: number;
  side: number;
  icon: string;
  reward_zh: string;
  prev_achievement_id: number | null;
  achievement_flags: number;
  cu_flags: number;
  detail_json: Json;
}

export interface AchievementCriteriaTable {
  id: number;
  achievement_id: number;
  criteria_type: number;
  asset_id: number;
  quantity: number;
  description_zh: string;
  order_index: number;
}

export interface AchievementCategoriesTable {
  id: number;
  parent_id: number | null;
  name_zh: string;
  name_en: string;
  ui_order: number;
}

export interface ZonesTable {
  id: number;
  map_id: number;
  parent_zone_id: number | null;
  name_zh: string;
  name_en: string;
  zone_type: 'outdoor' | 'dungeon' | 'raid' | 'battleground' | 'arena';
  continent_id: number | null;
  min_level: number;
  max_level: number;
  floor_count: number;
  expansion: number;
  /** 运营方未开放（disables 表 MAP 行 / mod-keep-out 封禁）：列表标注，详情横幅 */
  disabled: number;
  detail_json: Json;
}

export interface FactionsTable {
  id: number;
  parent_faction_id: number | null;
  name_zh: string;
  name_en: string;
  description_zh: string | null;
  side: number;
  category_id: number | null;
  detail_json: Json;
}

export interface ItemSetsTable {
  id: number;
  name_zh: string;
  name_en: string;
  class_mask: number;
  set_type: 'tier' | 'pvp' | 'dungeon' | 'profession' | 'event' | 'other';
  min_item_level: number;
  max_item_level: number;
  piece_count: number;
  items_json: Json;
  bonuses_json: Json;
}

export interface MountsTable {
  spell_id: number;
  item_id: number | null;
  creature_id: number | null;
  name_zh: string;
  name_en: string;
  icon: string;
  mount_type: 'ground' | 'flying' | 'aquatic' | 'multi';
  source_mask: number;
  speed_ground: number;
  speed_flying: number;
  cu_flags: number;
  detail_json: Json;
}

export interface TitlesTable {
  id: number;
  name_male_zh: string;
  name_female_zh: string;
  name_en: string;
  side: number;
  source_json: Json;
}

export interface CurrenciesTable {
  id: number;
  item_id: number;
  category_id: number | null;
  category_name_zh: string;
  category_name_en: string;
  name_zh: string;
  name_en: string;
  icon: string;
  description_zh: string | null;
}

export interface EventsTable {
  id: number;
  holiday_id: number;
  name_zh: string;
  name_en: string;
  description_zh: string | null;
  icon: string;
  detail_json: Json;
}

// ============================================================
// B. 字典与动态 Tooltip 辅助表（8）
// ============================================================

export interface TalentsTable {
  id: number;
  tab_id: number;
  row_index: number;
  col_index: number;
  rank_spell_ids_json: Json;
  depends_on_talent_id: number | null;
  depends_on_rank: number | null;
}

export interface TalentTabsTable {
  id: number;
  class_mask: number;
  tab_index: number;
  name_zh: string;
  name_en: string;
  icon: string;
  background_file: string;
}

export interface GlyphsTable {
  id: number;
  spell_id: number;
  item_id: number | null;
  class_mask: number;
  glyph_type: number;
  name_zh: string;
  description_parsed_zh: string | null;
  icon: string;
}

export interface SkillLinesTable {
  id: number;
  category_id: number | null;
  category_name_zh: string;
  category_name_en: string;
  name_zh: string;
  name_en: string;
  description_zh: string | null;
  icon: string;
}

export interface ItemExtendedCostsTable {
  id: number;
  honor_points: number;
  arena_points: number;
  req_arena_rating: number;
  req_items_json: Json;
}

export interface ItemEnchantsTable {
  id: number;
  name_zh: string;
  name_en: string;
  gem_item_id: number | null;
  effects_json: Json;
  req_skill_id: number;
  req_skill_value: number;
}

export interface ItemRandomEnchantsTable {
  enchant_kind: 'property' | 'suffix';
  id: number;
  name_zh: string;
  name_en: string;
  enchant_ids_json: Json;
  allocation_pcts_json: Json;
}

export interface ScalingStatsTable {
  stat_kind: 'distribution' | 'values';
  id: number;
  payload_json: JsonValue;
}

// ============================================================
// C. 预计算关联与反查表（9）
// ============================================================

export interface LootIndexTable {
  id: Generated<number>;
  loot_type:
    | 'creature'
    | 'gameobject'
    | 'item'
    | 'fishing'
    | 'skinning'
    | 'disenchant'
    | 'prospecting'
    | 'milling'
    | 'pickpocketing'
    | 'mail'
    | 'spell';
  source_id: number;
  item_id: number;
  drop_chance: number;
  min_count: number;
  max_count: number;
  loot_mode: number;
  difficulty_tag: string;
  is_quest_required: number;
  reference_chain: string | null;
  condition_desc: string | null;
}

export interface ItemSourcesTable {
  id: Generated<number>;
  item_id: number;
  source_type:
    | 'drop'
    | 'vendor'
    | 'quest'
    | 'craft'
    | 'achievement'
    | 'container'
    | 'fishing'
    | 'mining'
    | 'herbalism'
    | 'skinning'
    | 'disenchant'
    | 'prospecting'
    | 'milling'
    | 'pickpocket'
    | 'event'
    | 'starter';
  ref_type: string;
  ref_id: number;
  difficulty_tag: string;
  zone_id: number | null;
  drop_chance: number | null;
  extra_json: Json;
}

export interface SpawnsTable {
  id: Generated<number>;
  entity_type: 'creature' | 'gameobject';
  entity_id: number;
  guid: number;
  map_id: number;
  zone_id: number | null;
  floor: number;
  area_x: number | null;
  area_y: number | null;
  world_x: number;
  world_y: number;
  world_z: number;
  respawn_sec: number | null;
  spawn_mask: number;
  phase_mask: number;
}

export type QuestRelationType =
  | 'starter_npc'
  | 'ender_npc'
  | 'starter_object'
  | 'ender_object'
  | 'starter_item'
  | 'prev_quest'
  | 'next_quest'
  | 'exclusive_group'
  | 'breadcrumb'
  | 'reward_item'
  | 'prev_quest_neg'
  | 'objective_npc'
  | 'objective_object'
  | 'required_item'
  | 'reward_choice_item'
  | 'reward_next_quest'
  /** 开始任务时给予的物品（quest_template.StartItem） */
  | 'provided_item';

export interface QuestRelationsTable {
  id: Generated<number>;
  quest_id: number;
  relation_type: QuestRelationType;
  ref_id: number;
}

export interface VendorsTable {
  id: Generated<number>;
  creature_id: number;
  item_id: number;
  extended_cost_id: number;
  max_count: number;
  incr_time_sec: number;
  buy_price: number;
}

export interface TrainersTable {
  id: Generated<number>;
  creature_id: number;
  trainer_type: number;
  requirement: number;
  spell_id: number;
  spell_cost: number;
  req_skill_id: number;
  req_skill_value: number;
  req_level: number;
  req_abilities_json: Json;
  greeting_zh: string;
}

export interface RecipesTable {
  spell_id: number;
  skill_line_id: number;
  product_item_id: number;
  product_count: number;
  req_skill_value: number;
  orange_level: number;
  yellow_level: number;
  green_level: number;
  gray_level: number;
  reagents_json: Json;
}

export interface RecipeReagentsTable {
  reagent_item_id: number;
  recipe_spell_id: number;
  reagent_count: number;
}

export type SpellRelationType =
  | 'item_trigger'
  | 'npc_cast'
  | 'glyph'
  | 'talent'
  /** item_template 法术槽 spelltrigger = 6：spell_id = 被教会法术，ref_id = 物品 */
  | 'item_teach'
  /** 效果 TriggerSpell：spell_id = 触发方，ref_id = 被触发法术 */
  | 'trigger'
  /** 效果 LearnSpell / LearnPetSpell：spell_id = 教学法术，ref_id = 被教会法术 */
  | 'teach';

export interface SpellRelationsTable {
  id: Generated<number>;
  spell_id: number;
  relation_type: SpellRelationType;
  ref_id: number;
  extra_json: Json;
}

// ============================================================
// D. 声音与音效表（4）
// ============================================================

export interface SoundsTable {
  id: number;
  sound_type: number;
  name: string;
  directory_base: string;
  volume: number;
  flags: number;
  min_distance: number;
  distance_cutoff: number;
  files_json: Json;
}

export interface CreatureSoundsTable {
  id: Generated<number>;
  creature_id: number;
  sound_id: number;
  activity: string;
  source: string;
}

export interface SpellSoundsTable {
  id: Generated<number>;
  spell_id: number;
  sound_id: number;
  activity: string;
}

export interface ItemSoundsTable {
  id: Generated<number>;
  item_id: number;
  sound_id: number;
  activity: string;
}

// ============================================================
// E. 3D 模型表（1）
// ============================================================

export interface ModelsTable {
  id: Generated<number>;
  kind: 'item' | 'creature';
  display_id: number;
  m2_key: string;
  skin_key: string;
  textures_json: Json;
}

// ============================================================
// F. 生态预览图表（1）
// ============================================================

export interface PreviewsTable {
  id: Generated<number>;
  entity_kind: 'item' | 'npc' | 'spell';
  entity_id: number;
  image_key: string;
  media_type: string;
  label: string;
  sort_order: number;
  source_kind: 'mount' | 'pet' | 'npc';
  source_id: number;
  source_path: string;
}

// ============================================================
// G. 全站统一检索表（1）
// ============================================================

export interface SearchIndexTable {
  entity_type:
    | 'item'
    | 'npc'
    | 'quest'
    | 'spell'
    | 'object'
    | 'achievement'
    | 'zone'
    | 'faction'
    | 'item_set'
    | 'mount'
    | 'title'
    | 'currency'
    | 'event'
    | 'skill';
  entity_id: number;
  name_zh: string;
  name_en: string;
  sub_text_zh: string;
  icon: string;
  quality: number;
  item_level: number;
  req_level: number;
  cu_flags: number;
  popularity: number;
}

// ============================================================
// G. 系统控制表（3，不参与原子切表）
// ============================================================

export interface SysSyncRunsTable {
  id: Generated<number>;
  sync_version: string;
  target_env: 'staging' | 'production';
  status: 'running' | 'succeeded' | 'failed';
  source_world_anchor: string;
  dbc_fingerprint: string;
  stats_json: Json;
  duration_ms: number | null;
  started_at: Date;
  finished_at: Date | null;
}

export interface SysMcpTokensTable {
  id: Generated<number>;
  name: string;
  token_hash: string;
  token_prefix: string;
  status: 'active' | 'revoked';
  scope: 'read_public' | 'read_full';
  allowed_tools_json: Json;
  qps_limit: number;
  daily_limit: number;
  expires_at: Date | null;
  last_used_at: Date | null;
  created_at: Generated<Date>;
}

export interface SysMcpAuditTable {
  id: Generated<number>;
  token_id: number | null;
  token_name: string;
  tool_name: string;
  args_summary: string;
  is_ok: number;
  error_code: string | null;
  result_count: number | null;
  duration_ms: number;
  client_ip: string;
  created_at: Generated<Date>;
}

export interface Database {
  wowdb_items: ItemsTable;
  wowdb_creatures: CreaturesTable;
  wowdb_quests: QuestsTable;
  wowdb_spells: SpellsTable;
  wowdb_objects: ObjectsTable;
  wowdb_achievements: AchievementsTable;
  wowdb_achievement_criteria: AchievementCriteriaTable;
  wowdb_achievement_categories: AchievementCategoriesTable;
  wowdb_zones: ZonesTable;
  wowdb_factions: FactionsTable;
  wowdb_item_sets: ItemSetsTable;
  wowdb_mounts: MountsTable;
  wowdb_titles: TitlesTable;
  wowdb_currencies: CurrenciesTable;
  wowdb_events: EventsTable;
  wowdb_talents: TalentsTable;
  wowdb_talent_tabs: TalentTabsTable;
  wowdb_glyphs: GlyphsTable;
  wowdb_skill_lines: SkillLinesTable;
  wowdb_item_extended_costs: ItemExtendedCostsTable;
  wowdb_item_enchants: ItemEnchantsTable;
  wowdb_item_random_enchants: ItemRandomEnchantsTable;
  wowdb_scaling_stats: ScalingStatsTable;
  wowdb_loot_index: LootIndexTable;
  wowdb_item_sources: ItemSourcesTable;
  wowdb_spawns: SpawnsTable;
  wowdb_quest_relations: QuestRelationsTable;
  wowdb_vendors: VendorsTable;
  wowdb_trainers: TrainersTable;
  wowdb_recipes: RecipesTable;
  wowdb_recipe_reagents: RecipeReagentsTable;
  wowdb_spell_relations: SpellRelationsTable;
  wowdb_sounds: SoundsTable;
  wowdb_creature_sounds: CreatureSoundsTable;
  wowdb_spell_sounds: SpellSoundsTable;
  wowdb_item_sounds: ItemSoundsTable;
  wowdb_models: ModelsTable;
  wowdb_previews: PreviewsTable;
  wowdb_search_index: SearchIndexTable;
  wowdb_sys_sync_runs: SysSyncRunsTable;
  wowdb_sys_mcp_tokens: SysMcpTokensTable;
  wowdb_sys_mcp_audit: SysMcpAuditTable;
}
