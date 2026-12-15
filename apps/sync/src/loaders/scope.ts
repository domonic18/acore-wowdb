import type { ContentTable } from '@acore-wowdb/db';

/**
 * 本轮（M1a-1 物品闭环）参与影子表与原子切换的表。
 * 其余业务表保持空表不切，后续每接入一类实体就把对应表加入本清单，渐进收敛到 32 张。
 */
export const ITEM_SCOPE_TABLES = [
  'wowdb_items',
  'wowdb_item_sources',
  'wowdb_loot_index',
  'wowdb_search_index',
] as const satisfies readonly ContentTable[];

export type ItemScopeTable = (typeof ITEM_SCOPE_TABLES)[number];

/**
 * NPC 闭环（M1a-2）参与影子表与原子切换的表。
 * 与物品共享 wowdb_search_index，因此两条管道都必须携带对方检索行的 carry-over，否则单独跑一方会清空另一方。
 */
export const NPC_SCOPE_TABLES = [
  'wowdb_creatures',
  'wowdb_spawns',
  'wowdb_search_index',
] as const satisfies readonly ContentTable[];

export type NpcScopeTable = (typeof NPC_SCOPE_TABLES)[number];

export function shadowName(table: string): string {
  return `${table}__next`;
}

export function oldName(table: string): string {
  return `${table}__old`;
}
