-- 存量库补列：wowdb_zones.disabled 由同步器按核心 disables 表（sourceType 2 MAP）与
-- mod-keep-out 封禁模块写入，列表保留并标注「未开放」；来源 / 难度 / 备注在 detail_json.disabled。
-- 重复执行时 ADD COLUMN 抛 ER_DUP_FIELDNAME(1060)，由 apps/sync 的 migrate 视为幂等跳过。
ALTER TABLE wowdb_zones
  ADD COLUMN disabled TINYINT(1) NOT NULL DEFAULT 0;
