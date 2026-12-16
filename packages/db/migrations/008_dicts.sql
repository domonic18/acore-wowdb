-- 008_dicts.sql — 阶段 5 增量：字典页（套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币）
-- 纯增量文件：仅 CREATE 新表 + ALTER 老表，不带 001 的其它表定义。

-- 成就分类树：Achievement_Category.dbc（86 行）；parent_id = -1 的根分类落 NULL
CREATE TABLE wowdb_achievement_categories (
  id         SMALLINT UNSIGNED NOT NULL,
  parent_id  SMALLINT UNSIGNED NULL,
  name_zh    VARCHAR(128) NOT NULL,
  name_en    VARCHAR(128) NOT NULL DEFAULT '',
  ui_order   SMALLINT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_parent (parent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 技能线分类名（SkillLineCategory.dbc，8 行），由法术管道一并写入
ALTER TABLE wowdb_skill_lines ADD COLUMN category_name_zh VARCHAR(64) NOT NULL DEFAULT '' AFTER category_id;
ALTER TABLE wowdb_skill_lines ADD COLUMN category_name_en VARCHAR(64) NOT NULL DEFAULT '' AFTER category_name_zh;

-- 货币分类名（CurrencyCategory.dbc，9 行），由字典管道一并写入
ALTER TABLE wowdb_currencies ADD COLUMN category_name_zh VARCHAR(64) NOT NULL DEFAULT '' AFTER category_id;
ALTER TABLE wowdb_currencies ADD COLUMN category_name_en VARCHAR(64) NOT NULL DEFAULT '' AFTER category_name_zh;

-- 检索表新增 event / skill 两种实体类型（枚举只允许末尾追加）
ALTER TABLE wowdb_search_index MODIFY COLUMN entity_type ENUM('item','npc','quest','spell','object','achievement',
  'zone','faction','item_set','mount','title','currency','event','skill') NOT NULL;
