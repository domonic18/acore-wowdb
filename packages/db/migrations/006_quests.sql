-- 阶段 3 增量：wowdb_quests 补根区域列（zone_or_sort ≥ 0 时沿 wowdb_zones.parent_zone_id 上溯；分类排序为 NULL），
-- wowdb_quest_relations.relation_type 在末尾追加 prev_quest_neg（PrevQuestID < 0：前置须「进行中」而非已完成）、
-- objective_npc / objective_object（RequiredNpcOrGo）、required_item（RequiredItemId）、reward_choice_item（可选奖励）、
-- reward_next_quest（quest_template.RewardNextQuest：交任务后的接续提示，系列「后续」反查用）、
-- provided_item（quest_template.StartItem：开始任务时给予的物品，物品页「用于任务」反查用）。
-- ENUM 只在末尾追加，存量值不重解释；ADD COLUMN 重复执行抛 ER_DUP_FIELDNAME(1060)，由 apps/sync 的 migrate 视为幂等跳过。
ALTER TABLE wowdb_quests
  ADD COLUMN zone_id SMALLINT UNSIGNED NULL AFTER zone_or_sort;

ALTER TABLE wowdb_quest_relations
  MODIFY COLUMN relation_type ENUM('starter_npc','ender_npc','starter_object','ender_object','starter_item',
                                  'prev_quest','next_quest','exclusive_group','breadcrumb','reward_item',
                                  'prev_quest_neg','objective_npc','objective_object','required_item',
                                  'reward_choice_item','reward_next_quest','provided_item') NOT NULL;
