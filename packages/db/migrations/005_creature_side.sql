-- 已部署库的补列迁移：001 只对新建库生效，存量库由本文件补齐 wowdb_creatures 的阵营归属列。
-- side 由 FactionTemplate.dbc OurMask / FriendlyMask / HostileMask 推导：0 中立 / 1 联盟 / 2 部落 / 3 双方（列表筛选项）。
-- 重复执行时 ADD COLUMN 抛 ER_DUP_FIELDNAME(1060)，由 apps/sync 的 migrate 视为幂等跳过。
ALTER TABLE wowdb_creatures
  ADD COLUMN side TINYINT UNSIGNED NOT NULL DEFAULT 0;
