import { shadowName } from './scope.js';
import { quoteIdent, type WowDbClient } from './target-db.js';

/**
 * 多管道共享表及其「归属列」：整表重建时必须把非本管道归属的行从线上表原样带入影子表，
 * 否则单独跑一个实体会清空其它实体的行。columns 为重新插入所需的列（自增 id 由影子表重新生成）。
 */
export const CARRY_OVER_TABLES = {
  wowdb_search_index: {
    ownerColumns: ['entity_type'],
    columns: [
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
    ],
  },
  wowdb_spawns: {
    ownerColumns: ['entity_type'],
    columns: [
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
    ],
  },
  wowdb_loot_index: {
    ownerColumns: ['loot_type'],
    columns: [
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
    ],
  },
  wowdb_item_sources: {
    ownerColumns: ['source_type', 'ref_type'],
    columns: [
      'item_id',
      'source_type',
      'ref_type',
      'ref_id',
      'difficulty_tag',
      'zone_id',
      'drop_chance',
      'extra_json',
    ],
  },
} as const;

export type CarryOverTableName = keyof typeof CARRY_OVER_TABLES;

export type CarryOverRow = Record<string, unknown>;

export interface CarryOverTableResult {
  readonly rows: readonly CarryOverRow[];
  /** key = 归属列取值以 ':' 连接（如 `drop:creature`），value = 切换前线上行数，供质量守卫核对未丢失 */
  readonly countsByOwner: ReadonlyMap<string, number>;
}

/** 本管道在各共享表上重建的归属；未列出的表不参与本管道 */
export type CarryOverOwners = Readonly<
  Partial<Record<CarryOverTableName, readonly (readonly string[])[]>>
>;

export type CarryOverBundle = Readonly<Partial<Record<CarryOverTableName, CarryOverTableResult>>>;

/** 守卫入参：表 → 归属 key → 切换前线上行数 */
export type CarryOverCounts = Readonly<
  ReadonlyMap<CarryOverTableName, ReadonlyMap<string, number>>
>;

export function ownerKey(values: readonly string[]): string {
  return values.join(':');
}

function countByOwner(
  rows: readonly CarryOverRow[],
  ownerColumns: readonly string[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = ownerColumns.map((column) => String(row[column])).join(':');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * 读取各共享表中「本次不重建」的归属行（只读线上表，写入由影子表阶段完成）。
 */
export async function readCarryOver(
  db: WowDbClient,
  owners: CarryOverOwners,
): Promise<CarryOverBundle> {
  const bundle: Partial<Record<CarryOverTableName, CarryOverTableResult>> = {};

  for (const table of Object.keys(CARRY_OVER_TABLES) as CarryOverTableName[]) {
    const rebuilt = owners[table];
    if (!rebuilt) continue;
    const spec = CARRY_OVER_TABLES[table];
    const params: string[] = [];
    const predicates = rebuilt
      .map((values) => {
        if (values.length !== spec.ownerColumns.length) {
          throw new Error(
            `${table} 归属列 ${spec.ownerColumns.join(',')} 与 ${values.join(':')} 数量不匹配`,
          );
        }
        const conditions = spec.ownerColumns.map((column, i) => {
          params.push(values[i]!);
          return `${column} = $${params.length}`;
        });
        return `(${conditions.join(' AND ')})`;
      })
      .join(' OR ');
    const rows = await db.query<CarryOverRow>(
      `SELECT ${spec.columns.join(', ')} FROM ${quoteIdent(table)} WHERE NOT (${predicates})`,
      params,
    );
    bundle[table] = { rows, countsByOwner: countByOwner(rows, spec.ownerColumns) };
  }

  return bundle;
}

/** 限量冒烟时只保留满足条件的 carry-over 行（如本次构建的物品），并同步重算计数供守卫核对 */
export function filterCarryOver(
  table: CarryOverTableName,
  result: CarryOverTableResult | undefined,
  predicate: (row: CarryOverRow) => boolean,
): CarryOverTableResult | undefined {
  if (!result) return undefined;
  const rows = result.rows.filter(predicate);
  return { rows, countsByOwner: countByOwner(rows, CARRY_OVER_TABLES[table].ownerColumns) };
}

/** 把 carry-over 行写入各共享表的影子表（与主写入分开调用，保持各自的列类型推断） */
export async function insertCarryOver(db: WowDbClient, bundle: CarryOverBundle): Promise<void> {
  for (const table of Object.keys(CARRY_OVER_TABLES) as CarryOverTableName[]) {
    const result = bundle[table];
    if (!result || result.rows.length === 0) continue;
    await db.insertMany<CarryOverRow>(
      shadowName(table),
      CARRY_OVER_TABLES[table].columns as readonly string[],
      result.rows,
    );
  }
}

/** 各共享表 carry-over 行数合计（「影子表写入完成」日志口径） */
export function totalCarryOverRows(bundle: CarryOverBundle): number {
  let total = 0;
  for (const table of Object.keys(CARRY_OVER_TABLES) as CarryOverTableName[]) {
    total += bundle[table]?.rows.length ?? 0;
  }
  return total;
}

/** 抽取守卫所需的「表 → 归属 → 行数」映射；无 carry-over 的表不出现在结果中 */
export function carryOverCounts(bundle: CarryOverBundle): CarryOverCounts {
  const counts = new Map<CarryOverTableName, ReadonlyMap<string, number>>();
  for (const table of Object.keys(bundle) as CarryOverTableName[]) {
    const result = bundle[table];
    if (result && result.countsByOwner.size > 0) counts.set(table, result.countsByOwner);
  }
  return counts;
}
