-- 010_models.sql — 阶段 8 增量：3D 模型（物品 / 生物 display → M2 + SKIN + 纹理的 COS 对象键）
-- 纯增量文件：仅 CREATE 新表（1 张业务表，业务表合计 38 张、全库 41 张），001 不重复声明。

-- 模型条目：kind + display_id 唯一；m2_key / skin_key / textures_json[].key 为不带扩展名的 COS 路径键
-- （客户端拼 .m2 / .skin / .blp），由 `wowdb-sync assets models upload` 上传到 <COS_PREFIX>/models/<key>.<ext>
CREATE TABLE wowdb_models (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  kind           ENUM('item','creature') NOT NULL,
  display_id     INT UNSIGNED NOT NULL,
  m2_key         VARCHAR(255) NOT NULL,
  skin_key       VARCHAR(255) NOT NULL,
  textures_json  JSON NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_model_display (kind, display_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
