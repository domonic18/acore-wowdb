-- 阶段 4 增量（法术 / 坐骑 / 训练师 / 配方）：
-- wowdb_spells 补列表筛选用的小列 mechanic（SpellMechanic.dbc ID）/ dispel_type（SpellDispelType.dbc ID），
--   二者都是全表低基数维度，按位 / 等值筛选走 idx_filter 后的小结果集过滤即可，不另建索引；
-- wowdb_trainers 补 AC trainer.Type（trainer_type：0 职业 / 1 坐骑 / 2 专业 / 3 宠物）、trainer.Requirement
--   （requirement：职业训练师 = 职业 ID（1 战士 … 11 死亡骑士），其余 0；NPC「训练」页按此分组过滤）、
--   req_abilities_json（trainer_spell.ReqAbility1-3 非零项：学习前须已掌握的法术）
--   与 greeting_zh（trainer_locale.Greeting_lang zhCN，缺省回落 trainer.Greeting；同一训练师各行重复，接口取首行）；
-- wowdb_spell_relations.relation_type 在末尾追加 item_teach（item_template 法术槽 spelltrigger = 6：
--   spell_id = 被教会法术，ref_id = 物品）、trigger（效果 TriggerSpell：spell_id = 触发方，ref_id = 被触发法术）、
--   teach（效果 LearnSpell / LearnPetSpell：spell_id = 教学法术，ref_id = 被教会法术）。
-- ENUM 只在末尾追加，存量值不重解释；ADD COLUMN 重复执行抛 ER_DUP_FIELDNAME(1060)，由 apps/sync 的 migrate 视为幂等跳过
-- （同表的新列分语句声明：先建库的环境只缺后加的列时，前一条整条跳过、后一条仍能补上）。
ALTER TABLE wowdb_spells
  ADD COLUMN mechanic   TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER school_mask,
  ADD COLUMN dispel_type TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER mechanic;

ALTER TABLE wowdb_trainers
  ADD COLUMN trainer_type TINYINT UNSIGNED NOT NULL DEFAULT 0 AFTER creature_id,
  ADD COLUMN requirement  INT UNSIGNED NOT NULL DEFAULT 0 AFTER trainer_type,
  ADD COLUMN req_abilities_json JSON NULL AFTER req_level;

ALTER TABLE wowdb_trainers
  ADD COLUMN greeting_zh VARCHAR(255) NOT NULL DEFAULT '' AFTER req_abilities_json;

ALTER TABLE wowdb_spell_relations
  MODIFY COLUMN relation_type ENUM('item_trigger','npc_cast','glyph','talent',
                                  'item_teach','trigger','teach') NOT NULL;
