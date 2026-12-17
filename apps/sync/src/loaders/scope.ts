import type { ContentTable } from '@acore-wowdb/db';

import type { CarryOverOwners } from './carry-over.js';

/**
 * 本轮（M1a-1 物品闭环）参与影子表与原子切换的表。
 * 其余业务表保持空表不切，后续每接入一类实体就把对应表加入本清单，渐进收敛到 33 张。
 */
export const ITEM_SCOPE_TABLES = [
  'wowdb_items',
  'wowdb_item_sources',
  'wowdb_loot_index',
  'wowdb_search_index',
] as const satisfies readonly ContentTable[];

/**
 * 物品管道在各共享表上重建的归属：生物掉落来源 + 掉落 / 分解 loot_index + 物品检索行。
 * 其余来源（商人 / 容器 / 钓鱼 / 采集 …）由对应管道写入后在此 carry-over，
 * 并叠加进 wowdb_items.source_mask，因此全量同步把 items 放在最后执行。
 */
export const ITEM_CARRY_OVER_OWNERS: CarryOverOwners = {
  wowdb_search_index: [['item']],
  wowdb_loot_index: [['creature'], ['disenchant']],
  wowdb_item_sources: [['drop', 'creature']],
};

export type ItemScopeTable = (typeof ITEM_SCOPE_TABLES)[number];

/**
 * NPC 闭环（M1a-2）参与影子表与原子切换的表。
 * 与物品 / 物体共享 wowdb_search_index、与物体共享 wowdb_spawns，必须携带他方行 carry-over。
 */
export const NPC_SCOPE_TABLES = [
  'wowdb_creatures',
  'wowdb_spawns',
  'wowdb_search_index',
] as const satisfies readonly ContentTable[];

export const NPC_CARRY_OVER_OWNERS: CarryOverOwners = {
  wowdb_search_index: [['npc']],
  wowdb_spawns: [['creature']],
};

export type NpcScopeTable = (typeof NPC_SCOPE_TABLES)[number];

/** 区域闭环（阶段 2）：区域字典 + 检索行 */
export const ZONE_SCOPE_TABLES = [
  'wowdb_zones',
  'wowdb_search_index',
] as const satisfies readonly ContentTable[];

export const ZONE_CARRY_OVER_OWNERS: CarryOverOwners = {
  wowdb_search_index: [['zone']],
};

/** 物体闭环（阶段 2）：物体字典 + 刷新点 + 箱子 / 容器 / 钓鱼掉落 + 检索行 */
export const OBJECT_SCOPE_TABLES = [
  'wowdb_objects',
  'wowdb_spawns',
  'wowdb_loot_index',
  'wowdb_item_sources',
  'wowdb_search_index',
] as const satisfies readonly ContentTable[];

export const OBJECT_CARRY_OVER_OWNERS: CarryOverOwners = {
  wowdb_search_index: [['object']],
  wowdb_spawns: [['gameobject']],
  wowdb_loot_index: [['gameobject'], ['item'], ['fishing']],
  wowdb_item_sources: [
    ['drop', 'gameobject'],
    ['herbalism', 'gameobject'],
    ['mining', 'gameobject'],
    ['fishing', 'gameobject'],
    ['container', 'item'],
    ['fishing', 'zone'],
  ],
};

/** 商人闭环（阶段 2）：商人货架 + 扩展代价 + 出售来源 */
export const VENDOR_SCOPE_TABLES = [
  'wowdb_vendors',
  'wowdb_item_extended_costs',
  'wowdb_item_sources',
] as const satisfies readonly ContentTable[];

export const VENDOR_CARRY_OVER_OWNERS: CarryOverOwners = {
  wowdb_item_sources: [['vendor', 'creature']],
};

/** 任务闭环（阶段 3）：任务字典 + 关系 + 任务奖励来源 + 检索行 */
export const QUEST_SCOPE_TABLES = [
  'wowdb_quests',
  'wowdb_quest_relations',
  'wowdb_item_sources',
  'wowdb_search_index',
] as const satisfies readonly ContentTable[];

export const QUEST_CARRY_OVER_OWNERS: CarryOverOwners = {
  wowdb_search_index: [['quest']],
  wowdb_item_sources: [['quest', 'quest']],
};

/**
 * 法术闭环（阶段 4）：法术字典 + 坐骑 / 训练师 / 配方 / 材料 / 雕文 / 专业 / 天赋 + 关系 + 配方来源 + 检索行。
 * 共享 wowdb_search_index（spell / mount）与 wowdb_item_sources（craft），必须携带他方行 carry-over。
 */
export const SPELL_SCOPE_TABLES = [
  'wowdb_spells',
  'wowdb_mounts',
  'wowdb_trainers',
  'wowdb_recipes',
  'wowdb_recipe_reagents',
  'wowdb_glyphs',
  'wowdb_skill_lines',
  'wowdb_talents',
  'wowdb_talent_tabs',
  'wowdb_spell_relations',
  'wowdb_item_sources',
  'wowdb_search_index',
] as const satisfies readonly ContentTable[];

export const SPELL_CARRY_OVER_OWNERS: CarryOverOwners = {
  wowdb_search_index: [['spell'], ['mount']],
  wowdb_item_sources: [['craft', 'spell']],
};

export type SpellScopeTable = (typeof SPELL_SCOPE_TABLES)[number];

/**
 * 字典闭环（阶段 5）：套装 / 成就（含分类 / 标准）/ 阵营 / 头衔 / 货币 / 事件 + 检索行。
 * 共享 wowdb_search_index（achievement / item_set / faction / title / currency / event / skill），必须携带他方行 carry-over。
 */
export const DICT_SCOPE_TABLES = [
  'wowdb_item_sets',
  'wowdb_achievements',
  'wowdb_achievement_categories',
  'wowdb_achievement_criteria',
  'wowdb_factions',
  'wowdb_titles',
  'wowdb_currencies',
  'wowdb_events',
  'wowdb_search_index',
] as const satisfies readonly ContentTable[];

export const DICT_CARRY_OVER_OWNERS: CarryOverOwners = {
  wowdb_search_index: [
    ['achievement'],
    ['item_set'],
    ['faction'],
    ['title'],
    ['currency'],
    ['event'],
    ['skill'],
  ],
};

export type DictScopeTable = (typeof DICT_SCOPE_TABLES)[number];

/**
 * 声音闭环（阶段 7）：全部 SoundEntries + 生物 / 法术 / 物品三类关联表。
 * 四张表均为声音管道独占，无共享表，carry-over 为空。
 */
export const SOUND_SCOPE_TABLES = [
  'wowdb_sounds',
  'wowdb_creature_sounds',
  'wowdb_spell_sounds',
  'wowdb_item_sounds',
] as const satisfies readonly ContentTable[];

export const SOUND_CARRY_OVER_OWNERS: CarryOverOwners = {};

export type SoundScopeTable = (typeof SOUND_SCOPE_TABLES)[number];

/**
 * 3D 模型闭环（阶段 8）：物品 / 生物 display → M2 + SKIN + 纹理的 COS 对象键。
 * 表为模型管道独占，无共享表，carry-over 为空。
 */
export const MODEL_SCOPE_TABLES = ['wowdb_models'] as const satisfies readonly ContentTable[];

export const MODEL_CARRY_OVER_OWNERS: CarryOverOwners = {};

export type ModelScopeTable = (typeof MODEL_SCOPE_TABLES)[number];

/**
 * 生态预览图闭环（阶段 9）：acore-resouces 的 mount / pet / npc 截图 → 物品 / NPC / 法术。
 * 表为预览图管道独占，无共享表，carry-over 为空。
 */
export const PREVIEW_SCOPE_TABLES = ['wowdb_previews'] as const satisfies readonly ContentTable[];

export const PREVIEW_CARRY_OVER_OWNERS: CarryOverOwners = {};

export type PreviewScopeTable = (typeof PREVIEW_SCOPE_TABLES)[number];

export function shadowName(table: string): string {
  return `${table}__next`;
}

export function oldName(table: string): string {
  return `${table}__old`;
}
