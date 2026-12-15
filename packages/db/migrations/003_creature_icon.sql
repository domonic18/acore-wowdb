-- 已部署库的补列迁移：001 只对新建库生效，存量库由本文件补齐 wowdb_creatures 的图标列。
-- 重复执行时 ADD COLUMN 抛 ER_DUP_FIELDNAME(1060)，由 apps/sync 的 migrate 视为幂等跳过。
ALTER TABLE wowdb_creatures
  ADD COLUMN icon VARCHAR(64) NOT NULL DEFAULT '',
  ADD COLUMN display_id INT UNSIGNED NULL;
