import type {
  ItemSourcesTable,
  LootIndexTable,
  SearchIndexTable,
  SpawnsTable,
} from '@acore-wowdb/db';

/**
 * 多管道共享表（search_index / spawns / loot_index / item_sources）的插入列清单，原在各管道重复声明。
 * 自增 id 由影子表重新生成，不在清单内；与 CARRY_OVER_TABLES 的 columns 同口径（id 列除外）。
 * 编译期完整性断言：表类型新增列而清单漏加时 tsc 报错并列出缺失列名。
 */

type MissingColumns<Row, Listed extends PropertyKey, Id extends PropertyKey> = Exclude<
  Exclude<keyof Row, Id>,
  Listed
>;

function defineColumns<Row, Id extends PropertyKey = never>() {
  return <const T extends readonly Exclude<keyof Row, Id>[]>(
    columns: T &
      ([MissingColumns<Row, T[number], Id>] extends [never]
        ? unknown
        : { readonly 缺少列: MissingColumns<Row, T[number], Id> }),
  ): T => columns;
}

export const SEARCH_INDEX_COLUMNS = defineColumns<SearchIndexTable>()([
  'entity_type',
  'entity_id',
  'name_zh',
  'name_en',
  'sub_text_zh',
  'icon',
  'quality',
  'item_level',
  'req_level',
  'cu_flags',
  'popularity',
]);

export const SPAWN_COLUMNS = defineColumns<SpawnsTable, 'id'>()([
  'entity_type',
  'entity_id',
  'guid',
  'map_id',
  'zone_id',
  'floor',
  'area_x',
  'area_y',
  'world_x',
  'world_y',
  'world_z',
  'respawn_sec',
  'spawn_mask',
  'phase_mask',
]);

export const LOOT_INDEX_COLUMNS = defineColumns<LootIndexTable, 'id'>()([
  'loot_type',
  'source_id',
  'item_id',
  'drop_chance',
  'min_count',
  'max_count',
  'loot_mode',
  'difficulty_tag',
  'is_quest_required',
  'reference_chain',
  'condition_desc',
]);

export const ITEM_SOURCE_COLUMNS = defineColumns<ItemSourcesTable, 'id'>()([
  'item_id',
  'source_type',
  'ref_type',
  'ref_id',
  'difficulty_tag',
  'zone_id',
  'drop_chance',
  'extra_json',
]);
