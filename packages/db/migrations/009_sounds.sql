-- 009_sounds.sql — 阶段 7 增量：声音 / 音效（SoundEntries.dbc + 生物 / 法术 / 物品关联）
-- 纯增量文件：仅 CREATE 新表（4 张业务表，业务表合计 37 张、全库 40 张），001 不重复声明。

-- SoundEntries.dbc（12,941 行）：单条音效定义；files_json = [{slot, path, key}]（key 为 COS 音频对象名）
CREATE TABLE wowdb_sounds (
  id               INT UNSIGNED NOT NULL,
  sound_type       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  name             VARCHAR(160) NOT NULL,
  directory_base   VARCHAR(255) NOT NULL DEFAULT '',
  volume           FLOAT NOT NULL DEFAULT 0,
  flags            INT UNSIGNED NOT NULL DEFAULT 0,
  min_distance     FLOAT NOT NULL DEFAULT 0,
  distance_cutoff  FLOAT NOT NULL DEFAULT 0,
  files_json       JSON NULL,
  PRIMARY KEY (id),
  KEY idx_type (sound_type),
  KEY idx_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 生物音效：CreatureSoundData.dbc 活动音 + CreatureDisplayInfo.NPCSoundID → NPCSounds（greeting/farewell/angry）
-- + creature_text.Sound（source='creature_text'，activity=''）
CREATE TABLE wowdb_creature_sounds (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  creature_id  INT UNSIGNED NOT NULL,
  sound_id     INT UNSIGNED NOT NULL,
  activity     VARCHAR(32) NOT NULL DEFAULT '',
  source       VARCHAR(16) NOT NULL DEFAULT 'sound_data',
  PRIMARY KEY (id),
  UNIQUE KEY uk_creature_sound (creature_id, sound_id, activity, source),
  KEY idx_creature (creature_id, sound_id),
  KEY idx_sound (sound_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 法术音效：Spell.SpellVisualID_1/2 → SpellVisual 的 14 个 kit 槽 → SpellVisualKit.SoundID
CREATE TABLE wowdb_spell_sounds (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  spell_id   INT UNSIGNED NOT NULL,
  sound_id   INT UNSIGNED NOT NULL,
  activity   VARCHAR(32) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  UNIQUE KEY uk_spell_sound (spell_id, sound_id, activity),
  KEY idx_spell (spell_id),
  KEY idx_sound (sound_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 物品音效：Item.dbc ⋈ ItemSubClass / WeaponImpactSounds / WeaponSwingSounds2 / SheatheSoundLookups（+ SoundType 9 拾取/放下启发式）
CREATE TABLE wowdb_item_sounds (
  id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  item_id   INT UNSIGNED NOT NULL,
  sound_id  INT UNSIGNED NOT NULL,
  activity  VARCHAR(32) NOT NULL DEFAULT '',
  PRIMARY KEY (id),
  UNIQUE KEY uk_item_sound (item_id, sound_id, activity),
  KEY idx_item (item_id),
  KEY idx_sound (sound_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
