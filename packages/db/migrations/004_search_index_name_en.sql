-- 联想接口（GET /api/v1/search/suggest）按英文名前缀匹配（name_en LIKE 'abc%'），与 idx_name_zh 对称，
-- 避免 OR 合并中英文前缀时退化成全表扫描；001 仅对新建库生效，存量库由本文件补齐。
-- 影子表由 CREATE TABLE … LIKE 复制索引，apps/sync 无需改动。
-- 重复执行时 ADD INDEX 抛 ER_DUP_KEYNAME(1061)，由 apps/sync 的 migrate 视为幂等跳过。
ALTER TABLE wowdb_search_index
  ADD INDEX idx_name_en (name_en(32));
