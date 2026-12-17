-- acore-wowdb 业务表 DDL（32 张，参与原子 RENAME TABLE 切换；另 wowdb_achievement_categories 由 008_dicts.sql、wowdb_sounds / wowdb_creature_sounds / wowdb_spell_sounds / wowdb_item_sounds 由 009_sounds.sql、wowdb_models 由 010_models.sql、wowdb_previews 由 011_previews.sql 增量创建，业务表合计 39 张）
-- 命名与字段规范见 docs/arch/02-数据库与同步架构设计.md §2：
--   表前缀 wowdb_<复数蛇形>；主键统一 id（天然法术标识用 spell_id，ID 重叠的合并 DBC 用联合自然主键）；
--   外键统一 <单数实体名>_id；字段全小写 snake_case；键列强制 NOT NULL；索引命名 uk_/idx_/ft_

-- ============================================================
-- A. 核心实体宽表（14 张）
-- ============================================================

CREATE TABLE wowdb_items (
  id                   INT UNSIGNED NOT NULL,
  name_zh              VARCHAR(160) NOT NULL,
  name_en              VARCHAR(160) NOT NULL DEFAULT '',
  description_zh       TEXT NULL,
  description_en       TEXT NULL,
  icon                 VARCHAR(64) NOT NULL DEFAULT '',
  display_id           INT UNSIGNED NOT NULL DEFAULT 0,
  quality              TINYINT UNSIGNED NOT NULL DEFAULT 0,
  item_class           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  item_subclass        SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  inventory_type       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  item_level           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  required_level       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  bonding              TINYINT UNSIGNED NOT NULL DEFAULT 0,
  allowable_class_mask INT UNSIGNED NOT NULL DEFAULT 0,
  allowable_race_mask  INT UNSIGNED NOT NULL DEFAULT 0,
  item_set_id          SMALLINT UNSIGNED NULL,
  source_mask          INT UNSIGNED NOT NULL DEFAULT 0,
  armor                INT UNSIGNED NOT NULL DEFAULT 0,
  dps                  DECIMAL(7,2) NULL,
  delay                SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  stat_str             SMALLINT NOT NULL DEFAULT 0,
  stat_agi             SMALLINT NOT NULL DEFAULT 0,
  stat_sta             SMALLINT NOT NULL DEFAULT 0,
  stat_int             SMALLINT NOT NULL DEFAULT 0,
  stat_spi             SMALLINT NOT NULL DEFAULT 0,
  stat_sp              SMALLINT NOT NULL DEFAULT 0,
  stat_ap              SMALLINT NOT NULL DEFAULT 0,
  stat_crit            SMALLINT NOT NULL DEFAULT 0,
  stat_haste           SMALLINT NOT NULL DEFAULT 0,
  stat_hit             SMALLINT NOT NULL DEFAULT 0,
  stat_arp             SMALLINT NOT NULL DEFAULT 0,
  stat_resil           SMALLINT NOT NULL DEFAULT 0,
  cu_flags             INT UNSIGNED NOT NULL DEFAULT 0,
  detail_json          JSON NULL,
  PRIMARY KEY (id),
  KEY idx_filter (cu_flags, item_class, item_subclass, quality, item_level),
  KEY idx_slot (inventory_type, item_level),
  KEY idx_item_set (item_set_id),
  KEY idx_display (display_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_creatures (
  id                  INT UNSIGNED NOT NULL,
  name_zh             VARCHAR(160) NOT NULL,
  name_en             VARCHAR(160) NOT NULL DEFAULT '',
  sub_name_zh         VARCHAR(160) NOT NULL DEFAULT '',
  sub_name_en         VARCHAR(160) NOT NULL DEFAULT '',
  icon                VARCHAR(64) NOT NULL DEFAULT '',
  display_id          INT UNSIGNED NULL,
  min_level           SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  max_level           SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  rank_type           TINYINT UNSIGNED NOT NULL DEFAULT 0,
  creature_type       TINYINT UNSIGNED NOT NULL DEFAULT 0,
  family_id           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  faction_id          SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  side                TINYINT UNSIGNED NOT NULL DEFAULT 0,
  npc_flags           INT UNSIGNED NOT NULL DEFAULT 0,
  zone_id             SMALLINT UNSIGNED NULL,
  base_creature_id    INT UNSIGNED NULL,
  difficulty_ids_json JSON NULL,
  is_boss             TINYINT(1) NOT NULL DEFAULT 0,
  cu_flags            INT UNSIGNED NOT NULL DEFAULT 0,
  detail_json         JSON NULL,
  PRIMARY KEY (id),
  KEY idx_filter (cu_flags, creature_type, rank_type, max_level),
  KEY idx_zone (zone_id, is_boss),
  KEY idx_base (base_creature_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_quests (
  id              INT UNSIGNED NOT NULL,
  title_zh        VARCHAR(255) NOT NULL,
  title_en        VARCHAR(255) NOT NULL DEFAULT '',
  zone_or_sort    INT NOT NULL DEFAULT 0,
  -- 根区域 ID（zone_or_sort ≥ 0 时沿 parent_zone_id 上溯，供区域页按根区域聚合）；分类排序为 NULL
  zone_id         SMALLINT UNSIGNED NULL,
  quest_level     SMALLINT NOT NULL DEFAULT 0,
  min_level       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  quest_type      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  side            TINYINT UNSIGNED NOT NULL DEFAULT 3,
  quest_flags     INT UNSIGNED NOT NULL DEFAULT 0,
  is_daily        TINYINT(1) NOT NULL DEFAULT 0,
  is_repeatable   TINYINT(1) NOT NULL DEFAULT 0,
  exclusive_group INT NOT NULL DEFAULT 0,
  reward_xp       INT UNSIGNED NOT NULL DEFAULT 0,
  reward_money    INT UNSIGNED NOT NULL DEFAULT 0,
  cu_flags        INT UNSIGNED NOT NULL DEFAULT 0,
  detail_json     JSON NULL,
  PRIMARY KEY (id),
  KEY idx_filter (cu_flags, zone_or_sort, side, quest_level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_spells (
  id                    INT UNSIGNED NOT NULL,
  name_zh               VARCHAR(160) NOT NULL,
  name_en               VARCHAR(160) NOT NULL DEFAULT '',
  rank_zh               VARCHAR(64) NOT NULL DEFAULT '',
  description_raw_zh    TEXT NULL,
  description_parsed_zh TEXT NULL,
  aura_parsed_zh        TEXT NULL,
  icon                  VARCHAR(64) NOT NULL DEFAULT '',
  category_type         SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  school_mask           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  mechanic              TINYINT UNSIGNED NOT NULL DEFAULT 0,
  dispel_type           TINYINT UNSIGNED NOT NULL DEFAULT 0,
  spell_level           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  class_mask            INT UNSIGNED NOT NULL DEFAULT 0,
  skill_line_id         SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  cast_time_ms          INT UNSIGNED NOT NULL DEFAULT 0,
  cooldown_ms           INT UNSIGNED NOT NULL DEFAULT 0,
  duration_ms           INT UNSIGNED NOT NULL DEFAULT 0,
  range_max             DECIMAL(7,2) NULL,
  is_mount              TINYINT(1) NOT NULL DEFAULT 0,
  cu_flags              INT UNSIGNED NOT NULL DEFAULT 0,
  detail_json           JSON NULL,
  PRIMARY KEY (id),
  KEY idx_filter (cu_flags, category_type, class_mask, spell_level),
  KEY idx_skill (skill_line_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_objects (
  id              INT UNSIGNED NOT NULL,
  name_zh         VARCHAR(160) NOT NULL,
  name_en         VARCHAR(160) NOT NULL DEFAULT '',
  object_type     TINYINT UNSIGNED NOT NULL DEFAULT 0,
  display_id      INT UNSIGNED NOT NULL DEFAULT 0,
  req_skill_id    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  req_skill_value SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  zone_id         SMALLINT UNSIGNED NULL,
  cu_flags        INT UNSIGNED NOT NULL DEFAULT 0,
  detail_json     JSON NULL,
  PRIMARY KEY (id),
  KEY idx_filter (cu_flags, object_type, req_skill_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_achievements (
  id                   SMALLINT UNSIGNED NOT NULL,
  name_zh              VARCHAR(160) NOT NULL,
  name_en              VARCHAR(160) NOT NULL DEFAULT '',
  description_zh       TEXT NULL,
  category_id          SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  parent_category_id   SMALLINT UNSIGNED NULL,
  points               SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  side                 TINYINT UNSIGNED NOT NULL DEFAULT 3,
  icon                 VARCHAR(64) NOT NULL DEFAULT '',
  reward_zh            VARCHAR(255) NOT NULL DEFAULT '',
  prev_achievement_id  SMALLINT UNSIGNED NULL,
  achievement_flags    INT UNSIGNED NOT NULL DEFAULT 0,
  cu_flags             INT UNSIGNED NOT NULL DEFAULT 0,
  detail_json          JSON NULL,
  PRIMARY KEY (id),
  KEY idx_category (category_id, side)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_achievement_criteria (
  id             INT UNSIGNED NOT NULL,
  achievement_id SMALLINT UNSIGNED NOT NULL,
  criteria_type  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  asset_id       INT UNSIGNED NOT NULL DEFAULT 0,
  quantity       INT UNSIGNED NOT NULL DEFAULT 0,
  description_zh VARCHAR(255) NOT NULL DEFAULT '',
  order_index    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_achievement (achievement_id, order_index),
  KEY idx_asset (criteria_type, asset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_zones (
  id             SMALLINT UNSIGNED NOT NULL,
  map_id         SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  parent_zone_id SMALLINT UNSIGNED NULL,
  name_zh        VARCHAR(160) NOT NULL,
  name_en        VARCHAR(160) NOT NULL DEFAULT '',
  zone_type      ENUM('outdoor','dungeon','raid','battleground','arena') NOT NULL DEFAULT 'outdoor',
  continent_id   SMALLINT UNSIGNED NULL,
  min_level      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  max_level      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  floor_count    TINYINT UNSIGNED NOT NULL DEFAULT 1,
  expansion      TINYINT UNSIGNED NOT NULL DEFAULT 2,
  disabled       TINYINT(1) NOT NULL DEFAULT 0,
  detail_json    JSON NULL,
  PRIMARY KEY (id),
  KEY idx_map (map_id),
  KEY idx_type (zone_type, continent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_factions (
  id                SMALLINT UNSIGNED NOT NULL,
  parent_faction_id SMALLINT UNSIGNED NULL,
  name_zh           VARCHAR(160) NOT NULL,
  name_en           VARCHAR(160) NOT NULL DEFAULT '',
  description_zh    TEXT NULL,
  side              TINYINT UNSIGNED NOT NULL DEFAULT 3,
  category_id       SMALLINT UNSIGNED NULL,
  detail_json       JSON NULL,
  PRIMARY KEY (id),
  KEY idx_parent (parent_faction_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_item_sets (
  id             SMALLINT UNSIGNED NOT NULL,
  name_zh        VARCHAR(160) NOT NULL,
  name_en        VARCHAR(160) NOT NULL DEFAULT '',
  class_mask     INT UNSIGNED NOT NULL DEFAULT 0,
  set_type       ENUM('tier','pvp','dungeon','profession','event','other') NOT NULL DEFAULT 'other',
  min_item_level SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  max_item_level SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  piece_count    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  items_json     JSON NULL,
  bonuses_json   JSON NULL,
  PRIMARY KEY (id),
  KEY idx_class (class_mask, min_item_level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 主键用 spell_id：兼容无对应物品的纯法术坐骑（如职业坐骑），item_id 允许 NULL
CREATE TABLE wowdb_mounts (
  spell_id      INT UNSIGNED NOT NULL,
  item_id       INT UNSIGNED NULL,
  creature_id   INT UNSIGNED NULL,
  name_zh       VARCHAR(160) NOT NULL,
  name_en       VARCHAR(160) NOT NULL DEFAULT '',
  icon          VARCHAR(64) NOT NULL DEFAULT '',
  mount_type    ENUM('ground','flying','aquatic','multi') NOT NULL DEFAULT 'ground',
  source_mask   INT UNSIGNED NOT NULL DEFAULT 0,
  speed_ground  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  speed_flying  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  cu_flags      INT UNSIGNED NOT NULL DEFAULT 0,
  detail_json   JSON NULL,
  PRIMARY KEY (spell_id),
  KEY idx_item (item_id),
  KEY idx_type (cu_flags, mount_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_titles (
  id             SMALLINT UNSIGNED NOT NULL,
  name_male_zh   VARCHAR(160) NOT NULL,
  name_female_zh VARCHAR(160) NOT NULL DEFAULT '',
  name_en        VARCHAR(160) NOT NULL DEFAULT '',
  side           TINYINT UNSIGNED NOT NULL DEFAULT 3,
  source_json    JSON NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- item_id 唯一键列强制 NOT NULL：无对应物品的货币以 0 占位
-- （若源 CurrencyTypes.dbc 出现多个 item_id=0，M1a 同步器需降级为普通索引）
CREATE TABLE wowdb_currencies (
  id                SMALLINT UNSIGNED NOT NULL,
  item_id           INT UNSIGNED NOT NULL DEFAULT 0,
  category_id       SMALLINT UNSIGNED NULL,
  category_name_zh  VARCHAR(64) NOT NULL DEFAULT '',
  category_name_en  VARCHAR(64) NOT NULL DEFAULT '',
  name_zh           VARCHAR(160) NOT NULL,
  name_en           VARCHAR(160) NOT NULL DEFAULT '',
  icon              VARCHAR(64) NOT NULL DEFAULT '',
  description_zh    TEXT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_item (item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_events (
  id             SMALLINT UNSIGNED NOT NULL,
  holiday_id     INT UNSIGNED NOT NULL DEFAULT 0,
  name_zh        VARCHAR(160) NOT NULL,
  name_en        VARCHAR(160) NOT NULL DEFAULT '',
  description_zh TEXT NULL,
  icon           VARCHAR(64) NOT NULL DEFAULT '',
  detail_json    JSON NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- B. 字典与动态 Tooltip 辅助表（8 张）
-- ============================================================

CREATE TABLE wowdb_talents (
  id                    INT UNSIGNED NOT NULL,
  tab_id                SMALLINT UNSIGNED NOT NULL,
  row_index             TINYINT UNSIGNED NOT NULL DEFAULT 0,
  col_index             TINYINT UNSIGNED NOT NULL DEFAULT 0,
  rank_spell_ids_json   JSON NULL,
  depends_on_talent_id  INT UNSIGNED NULL,
  depends_on_rank       TINYINT UNSIGNED NULL,
  PRIMARY KEY (id),
  KEY idx_tab (tab_id, row_index, col_index)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_talent_tabs (
  id              SMALLINT UNSIGNED NOT NULL,
  class_mask      INT UNSIGNED NOT NULL DEFAULT 0,
  tab_index       TINYINT UNSIGNED NOT NULL DEFAULT 0,
  name_zh         VARCHAR(160) NOT NULL,
  name_en         VARCHAR(160) NOT NULL DEFAULT '',
  icon            VARCHAR(64) NOT NULL DEFAULT '',
  background_file VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_glyphs (
  id                     INT UNSIGNED NOT NULL,
  spell_id               INT UNSIGNED NOT NULL,
  item_id                INT UNSIGNED NULL,
  class_mask             INT UNSIGNED NOT NULL DEFAULT 0,
  glyph_type             TINYINT UNSIGNED NOT NULL DEFAULT 1,
  name_zh                VARCHAR(160) NOT NULL,
  description_parsed_zh  TEXT NULL,
  icon                   VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  KEY idx_spell (spell_id),
  KEY idx_item (item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_skill_lines (
  id                SMALLINT UNSIGNED NOT NULL,
  category_id       SMALLINT UNSIGNED NULL,
  category_name_zh  VARCHAR(64) NOT NULL DEFAULT '',
  category_name_en  VARCHAR(64) NOT NULL DEFAULT '',
  name_zh           VARCHAR(160) NOT NULL,
  name_en           VARCHAR(160) NOT NULL DEFAULT '',
  description_zh    TEXT NULL,
  icon              VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_item_extended_costs (
  id                INT UNSIGNED NOT NULL,
  honor_points      INT UNSIGNED NOT NULL DEFAULT 0,
  arena_points      INT UNSIGNED NOT NULL DEFAULT 0,
  req_arena_rating  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  req_items_json    JSON NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_item_enchants (
  id              INT UNSIGNED NOT NULL,
  name_zh         VARCHAR(160) NOT NULL DEFAULT '',
  name_en         VARCHAR(160) NOT NULL DEFAULT '',
  gem_item_id     INT UNSIGNED NULL,
  effects_json    JSON NULL,
  req_skill_id    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  req_skill_value SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ItemRandomProperties.dbc 与 ItemRandomSuffix.dbc 的 ID 均从 1 起始，故用 (enchant_kind, id) 联合自然主键
CREATE TABLE wowdb_item_random_enchants (
  enchant_kind         ENUM('property','suffix') NOT NULL,
  id                   INT UNSIGNED NOT NULL,
  name_zh              VARCHAR(160) NOT NULL DEFAULT '',
  name_en              VARCHAR(160) NOT NULL DEFAULT '',
  enchant_ids_json     JSON NULL,
  allocation_pcts_json JSON NULL,
  PRIMARY KEY (enchant_kind, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ScalingStatDistribution.dbc 与 ScalingStatValues.dbc 的 ID 重叠，故用 (stat_kind, id) 联合自然主键
CREATE TABLE wowdb_scaling_stats (
  stat_kind    ENUM('distribution','values') NOT NULL,
  id           INT UNSIGNED NOT NULL,
  payload_json JSON NOT NULL,
  PRIMARY KEY (stat_kind, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- C. 预计算关联与反查表（9 张）
-- ============================================================

CREATE TABLE wowdb_loot_index (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  loot_type         ENUM('creature','gameobject','item','fishing','skinning',
                         'disenchant','prospecting','milling','pickpocketing','mail','spell') NOT NULL,
  source_id         INT UNSIGNED NOT NULL,
  item_id           INT UNSIGNED NOT NULL,
  drop_chance       DECIMAL(7,4) NOT NULL,
  min_count         SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  max_count         SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  loot_mode         SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  difficulty_tag    VARCHAR(16) NOT NULL DEFAULT '',
  is_quest_required TINYINT(1) NOT NULL DEFAULT 0,
  reference_chain   VARCHAR(128) NULL,
  condition_desc    VARCHAR(255) NULL,
  PRIMARY KEY (id),
  KEY idx_source (loot_type, source_id, drop_chance DESC),
  KEY idx_item (item_id, loot_type, drop_chance DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_item_sources (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  item_id        INT UNSIGNED NOT NULL,
  source_type    ENUM('drop','vendor','quest','craft','achievement','container',
                      'fishing','mining','herbalism','skinning','disenchant',
                      'prospecting','milling','pickpocket','event','starter') NOT NULL,
  ref_type       VARCHAR(24) NOT NULL DEFAULT '',
  ref_id         INT UNSIGNED NOT NULL DEFAULT 0,
  difficulty_tag VARCHAR(16) NOT NULL DEFAULT '',
  zone_id        SMALLINT UNSIGNED NULL,
  drop_chance    DECIMAL(7,4) NULL,
  extra_json     JSON NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_item_source (item_id, source_type, ref_type, ref_id, difficulty_tag),
  KEY idx_item (item_id, source_type),
  KEY idx_source_type (source_type, zone_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_spawns (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entity_type  ENUM('creature','gameobject') NOT NULL,
  entity_id    INT UNSIGNED NOT NULL,
  guid         INT UNSIGNED NOT NULL DEFAULT 0,
  map_id       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  zone_id      SMALLINT UNSIGNED NULL,
  floor        TINYINT UNSIGNED NOT NULL DEFAULT 0,
  area_x       DECIMAL(6,3) NULL,
  area_y       DECIMAL(6,3) NULL,
  world_x      FLOAT NOT NULL DEFAULT 0,
  world_y      FLOAT NOT NULL DEFAULT 0,
  world_z      FLOAT NOT NULL DEFAULT 0,
  respawn_sec  INT UNSIGNED NULL,
  spawn_mask   INT UNSIGNED NOT NULL DEFAULT 1,
  phase_mask   INT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY idx_entity (entity_type, entity_id, zone_id, floor),
  KEY idx_zone (zone_id, floor, entity_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_quest_relations (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  quest_id      INT UNSIGNED NOT NULL,
  -- prev_quest 前置须已完成；prev_quest_neg（PrevQuestID < 0）前置须进行中；
  -- objective_* / required_item 为任务目标反查（RequiredNpcOrGo / RequiredItemId）；reward_choice_item 为可选奖励；
  -- reward_next_quest 为交任务后的接续提示；provided_item 为开始任务时给予的物品（StartItem）
  relation_type ENUM('starter_npc','ender_npc','starter_object','ender_object','starter_item',
                     'prev_quest','next_quest','exclusive_group','breadcrumb','reward_item',
                     'prev_quest_neg','objective_npc','objective_object','required_item','reward_choice_item',
                     'reward_next_quest','provided_item') NOT NULL,
  ref_id        INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_quest_rel (quest_id, relation_type, ref_id),
  KEY idx_ref (relation_type, ref_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_vendors (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  creature_id      INT UNSIGNED NOT NULL,
  item_id          INT UNSIGNED NOT NULL,
  extended_cost_id INT UNSIGNED NOT NULL DEFAULT 0,
  max_count        INT UNSIGNED NOT NULL DEFAULT 0,
  incr_time_sec    INT UNSIGNED NOT NULL DEFAULT 0,
  buy_price        INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_vendor_item (creature_id, item_id, extended_cost_id),
  KEY idx_item (item_id),
  KEY idx_creature (creature_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_trainers (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  creature_id        INT UNSIGNED NOT NULL,
  trainer_type       TINYINT UNSIGNED NOT NULL DEFAULT 0,
  requirement        INT UNSIGNED NOT NULL DEFAULT 0,
  spell_id           INT UNSIGNED NOT NULL,
  spell_cost         INT UNSIGNED NOT NULL DEFAULT 0,
  req_skill_id       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  req_skill_value    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  req_level          SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  req_abilities_json JSON NULL,
  greeting_zh        VARCHAR(255) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  UNIQUE KEY uk_trainer_spell (creature_id, spell_id),
  KEY idx_spell (spell_id),
  KEY idx_creature (creature_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_recipes (
  spell_id        INT UNSIGNED NOT NULL,
  skill_line_id   SMALLINT UNSIGNED NOT NULL,
  product_item_id INT UNSIGNED NOT NULL,
  product_count   SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  req_skill_value SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  orange_level    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  yellow_level    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  green_level     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  gray_level      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  reagents_json   JSON NULL,
  PRIMARY KEY (spell_id),
  KEY idx_skill (skill_line_id, req_skill_value),
  KEY idx_product (product_item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_recipe_reagents (
  reagent_item_id INT UNSIGNED NOT NULL,
  recipe_spell_id INT UNSIGNED NOT NULL,
  reagent_count   SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  PRIMARY KEY (reagent_item_id, recipe_spell_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE wowdb_spell_relations (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  spell_id      INT UNSIGNED NOT NULL,
  relation_type ENUM('item_trigger','npc_cast','glyph','talent',
                     'item_teach','trigger','teach') NOT NULL,
  ref_id        INT UNSIGNED NOT NULL DEFAULT 0,
  extra_json    JSON NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_spell_rel (spell_id, relation_type, ref_id),
  KEY idx_spell (spell_id, relation_type),
  KEY idx_ref (relation_type, ref_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- D. 全站统一检索表（1 张）
-- ============================================================

CREATE TABLE wowdb_search_index (
  entity_type ENUM('item','npc','quest','spell','object','achievement',
                   'zone','faction','item_set','mount','title','currency','event','skill') NOT NULL,
  entity_id   INT UNSIGNED NOT NULL,
  name_zh     VARCHAR(160) NOT NULL,
  name_en     VARCHAR(160) NOT NULL DEFAULT '',
  sub_text_zh VARCHAR(255) NOT NULL DEFAULT '',
  icon        VARCHAR(64) NOT NULL DEFAULT '',
  quality     TINYINT NOT NULL DEFAULT -1,
  item_level  SMALLINT NOT NULL DEFAULT 0,
  req_level   SMALLINT NOT NULL DEFAULT 0,
  cu_flags    INT UNSIGNED NOT NULL DEFAULT 0,
  popularity  INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (entity_type, entity_id),
  FULLTEXT KEY ft_zh (name_zh, sub_text_zh) WITH PARSER ngram,
  FULLTEXT KEY ft_en (name_en),
  KEY idx_name_zh (name_zh(32)),
  KEY idx_name_en (name_en(32)),
  KEY idx_entity_id (entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
