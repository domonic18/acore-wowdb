import type { RowDataPacket } from 'mysql2/promise';

import type { WorldDbClient } from './world-db.js';

/** disables.sourceType（DisableType.h）：1 任务、2 地图；其余（法术 / 成就 / 寻路）不涉及站内实体状态 */
const DISABLE_TYPE_QUEST = 1;
const DISABLE_TYPE_MAP = 2;

export interface DisabledMapEntry {
  readonly mapId: number;
  /** 难度位掩码（bit n-1 = 难度 n）；0 表示该行实际不生效任何难度 */
  readonly flags: number;
  readonly comment: string;
}

/** mod-keep-out 的 `mod_mko_map_lock` 行：模块按 `mapId = 当前地图 AND zoneID = 当前区域` 判定，任一为 NULL 的行永不命中 */
export interface KeepOutZoneRow {
  readonly mapId: number | null;
  readonly zoneId: number | null;
  readonly comment: string;
}

export interface DisableTables {
  readonly disabledQuestIds: ReadonlySet<number>;
  readonly disabledMaps: ReadonlyMap<number, DisabledMapEntry>;
  readonly keepOutZones: readonly KeepOutZoneRow[];
  /** 源库中不存在的表（非 AC 标准库 / 未装模块），调用方只告警不失败 */
  readonly missingTables: readonly string[];
}

const EMPTY_DISABLES: DisableTables = {
  disabledQuestIds: new Set(),
  disabledMaps: new Map(),
  keepOutZones: [],
  missingTables: [],
};
export { EMPTY_DISABLES };

interface DisableRow extends RowDataPacket {
  sourceType: number;
  entry: number;
  flags: number;
  comment: string | null;
}

interface KeepOutRow extends RowDataPacket {
  mapId: number | null;
  zoneID: number | null;
  comment: string | null;
}

function isMissingTable(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'ER_NO_SUCH_TABLE'
  );
}

/**
 * 读取运营方的显式禁用口径：核心 `disables`（任务不可接 / 地图不可进）与 mod-keep-out 封禁模块。
 * 两张表缺失都只记 missingTables（禁用集合为空），不阻塞同步。
 */
export async function extractDisables(worldDb: WorldDbClient): Promise<DisableTables> {
  const missingTables: string[] = [];

  let disableRows: DisableRow[] = [];
  try {
    disableRows = await worldDb.query<DisableRow>(
      'SELECT sourceType, entry, flags, comment FROM disables ORDER BY sourceType, entry',
    );
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    missingTables.push('disables');
  }

  let keepOutRows: KeepOutRow[] = [];
  try {
    keepOutRows = await worldDb.query<KeepOutRow>(
      'SELECT mapId, zoneID, comment FROM mod_mko_map_lock ORDER BY mapId, zoneID',
    );
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    missingTables.push('mod_mko_map_lock');
  }

  if (missingTables.length === 2) return { ...EMPTY_DISABLES, missingTables };

  const disabledQuestIds = new Set<number>();
  const disabledMaps = new Map<number, DisabledMapEntry>();
  for (const row of disableRows) {
    const entry = Number(row.entry);
    if (row.sourceType === DISABLE_TYPE_QUEST) disabledQuestIds.add(entry);
    else if (row.sourceType === DISABLE_TYPE_MAP && !disabledMaps.has(entry)) {
      disabledMaps.set(entry, {
        mapId: entry,
        flags: Number(row.flags),
        comment: (row.comment ?? '').trim(),
      });
    }
  }

  const keepOutZones: KeepOutZoneRow[] = keepOutRows.map((row) => ({
    mapId: row.mapId === null ? null : Number(row.mapId),
    zoneId: row.zoneID === null ? null : Number(row.zoneID),
    comment: (row.comment ?? '').trim(),
  }));

  return { disabledQuestIds, disabledMaps, keepOutZones, missingTables };
}
