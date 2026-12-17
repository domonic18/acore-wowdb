-- 011_previews.sql — 阶段 9 增量：生态预览图（acore-resouces 坐骑 / 宠物 / NPC 截图 → 物品 / NPC / 法术）
-- 纯增量文件：仅 CREATE 新表（1 张业务表，业务表合计 39 张、全库 42 张），001 不重复声明。

-- 预览图条目：entity_kind + entity_id + image_key 唯一；image_key 为不带前缀的 COS 路径键
-- （`<source_kind>/<sha1(relative_path)[0:20]><ext>`），由 `wowdb-sync assets previews upload`
-- 上传到 <COS_PREFIX>/previews/<image_key>；source_path 保留源端相对路径溯源
CREATE TABLE wowdb_previews (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  entity_kind    ENUM('item','npc','spell') NOT NULL,
  entity_id      INT UNSIGNED NOT NULL,
  image_key      VARCHAR(255) NOT NULL,
  media_type     VARCHAR(32) NOT NULL,
  label          VARCHAR(255) NOT NULL DEFAULT '',
  sort_order     INT UNSIGNED NOT NULL DEFAULT 0,
  source_kind    ENUM('mount','pet','npc') NOT NULL,
  source_id      INT UNSIGNED NOT NULL,
  source_path    VARCHAR(512) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_preview_entity_image (entity_kind, entity_id, image_key),
  KEY idx_preview_entity (entity_kind, entity_id, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
