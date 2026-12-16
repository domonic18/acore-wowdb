import type { RowDataPacket } from 'mysql2/promise';

import type { LockEntry, LockKey } from '../parsers/lock.js';
import type { DbcSource } from './dbc/dbc-source.js';
import { LOCK_FIELDS, LOCK_LAYOUT, LOCK_TYPE_FIELDS, LOCK_TYPE_LAYOUT } from './dbc/layouts.js';
import type { WorldDbClient } from './world-db.js';

/** 每把锁最多 8 组开启方式（Lock.dbc Type_1..8 / Index_1..8 / Skill_1..8） */
const LOCK_KEY_SLOTS = 8;

/** gameobject_template.Data0–Data9；Data1 / Data6 为有符号列（Data1 = -1 表示无掉落） */
const DATA_COLUMNS = Array.from({ length: 10 }, (_, i) => `gt.Data${i}`).join(', ');
const DATA_FIELDS = Array.from({ length: 10 }, (_, i) => `Data${i}` as const);

const OBJECT_TEMPLATE_SELECT = `SELECT gt.entry, gt.type, gt.displayId, gt.name, gt.IconName AS iconName,
  gt.castBarCaption, gt.size, ${DATA_COLUMNS},
  ga.faction, ga.flags, ga.mingold AS minGold, ga.maxgold AS maxGold
  FROM gameobject_template gt
  LEFT JOIN gameobject_template_addon ga ON ga.entry = gt.entry`;

export interface ObjectTemplateRow {
  readonly entry: number;
  /** SharedDefines.h GameObjectTypes */
  readonly type: number;
  readonly displayId: number;
  readonly name: string;
  readonly iconName: string;
  readonly castBarCaption: string;
  readonly size: number;
  /** Data0–Data9 原始值 */
  readonly data: readonly number[];
  /** gameobject_template_addon.faction；无 addon 行为 0 */
  readonly faction: number;
  readonly flags: number;
  readonly minGold: number;
  readonly maxGold: number;
}

export interface ObjectLocaleEntry {
  readonly nameZh: string;
  readonly castBarCaptionZh: string;
}

export interface ObjectExtractionResult {
  readonly templates: readonly ObjectTemplateRow[];
  readonly locales: ReadonlyMap<number, ObjectLocaleEntry>;
  /** Lock.dbc：lockId → 开启方式 */
  readonly locks: ReadonlyMap<number, LockEntry>;
  /** LockType.dbc：ID → zhCN 名（开锁 / 草药学 / 采矿 / 钓鱼 …） */
  readonly lockTypeNameZh: ReadonlyMap<number, string>;
  readonly dbcFingerprint: string;
  readonly sourceAnchor: string;
  readonly totalSourceCount: number;
}

interface RawObjectSqlRow extends RowDataPacket {
  entry: number;
  type: number;
  displayId: number;
  name: string;
  iconName: string;
  castBarCaption: string;
  size: number;
  Data0: number;
  Data1: number;
  Data2: number;
  Data3: number;
  Data4: number;
  Data5: number;
  Data6: number;
  Data7: number;
  Data8: number;
  Data9: number;
  faction: number | null;
  flags: number | null;
  minGold: number | null;
  maxGold: number | null;
}

interface RawObjectLocaleSqlRow extends RowDataPacket {
  entry: number;
  name: string | null;
  castBarCaption: string | null;
}

interface AnchorRow extends RowDataPacket {
  cnt: number;
  max_entry: number;
}

export interface ExtractObjectTemplatesOptions {
  /** 抽样条数（按 entry 升序取前 N 条），仅用于本地验证；省略为全量 */
  readonly limit?: number;
}

/** 读取 gameobject_template ⋈ _addon 与 zhCN locale；faction / flags / 金币范围在 addon 表 */
export async function extractObjectTemplates(
  worldDb: WorldDbClient,
  options: ExtractObjectTemplatesOptions = {},
): Promise<Omit<ObjectExtractionResult, 'locks' | 'lockTypeNameZh' | 'dbcFingerprint'>> {
  const anchorRows = await worldDb.query<AnchorRow>(
    'SELECT COUNT(*) AS cnt, COALESCE(MAX(entry), 0) AS max_entry FROM gameobject_template',
  );
  const totalSourceCount = Number(anchorRows[0]?.cnt ?? 0);
  const sourceAnchor = `gameobject_template:count=${totalSourceCount},max_entry=${Number(anchorRows[0]?.max_entry ?? 0)}`;

  const rawTemplates = options.limit
    ? await worldDb.query<RawObjectSqlRow>(
        `${OBJECT_TEMPLATE_SELECT} ORDER BY gt.entry ASC LIMIT ?`,
        [options.limit],
      )
    : await worldDb.query<RawObjectSqlRow>(`${OBJECT_TEMPLATE_SELECT} ORDER BY gt.entry ASC`);

  const templates: ObjectTemplateRow[] = rawTemplates.map((row) => ({
    entry: Number(row.entry),
    type: Number(row.type),
    displayId: Number(row.displayId),
    name: (row.name ?? '').trim(),
    iconName: (row.iconName ?? '').trim(),
    castBarCaption: (row.castBarCaption ?? '').trim(),
    size: Number(row.size),
    data: DATA_FIELDS.map((field) => Number(row[field])),
    faction: Number(row.faction ?? 0),
    flags: Number(row.flags ?? 0),
    minGold: Number(row.minGold ?? 0),
    maxGold: Number(row.maxGold ?? 0),
  }));

  const maxFetchedId = templates.length > 0 ? (templates[templates.length - 1]?.entry ?? 0) : 0;
  const localeRows =
    templates.length === 0
      ? []
      : await worldDb.query<RawObjectLocaleSqlRow>(
          options.limit
            ? `SELECT entry, name, castBarCaption FROM gameobject_template_locale
               WHERE locale = 'zhCN' AND entry <= ?`
            : `SELECT entry, name, castBarCaption FROM gameobject_template_locale WHERE locale = 'zhCN'`,
          options.limit ? [maxFetchedId] : [],
        );

  const locales = new Map<number, ObjectLocaleEntry>();
  for (const row of localeRows) {
    locales.set(row.entry, {
      nameZh: (row.name ?? '').trim(),
      castBarCaptionZh: (row.castBarCaption ?? '').trim(),
    });
  }

  return { templates, locales, sourceAnchor, totalSourceCount };
}

/** Lock.dbc + LockType.dbc → 锁的开启方式与 LockType zhCN 名（供箱子 / 采集点 / 钓鱼池的技能需求） */
export async function extractObjectLocks(dbcSource: DbcSource): Promise<{
  readonly locks: ReadonlyMap<number, LockEntry>;
  readonly lockTypeNameZh: ReadonlyMap<number, string>;
  readonly dbcFingerprint: string;
}> {
  const [lock, lockType] = await Promise.all([
    dbcSource.open(LOCK_LAYOUT),
    dbcSource.open(LOCK_TYPE_LAYOUT),
  ]);

  const locks = new Map<number, LockEntry>();
  for (let row = 0; row < lock.table.rowCount; row++) {
    const id = lock.table.uint32(row, LOCK_FIELDS.ID);
    const keys: LockKey[] = [];
    for (let slot = 0; slot < LOCK_KEY_SLOTS; slot++) {
      const type = lock.table.uint32(row, LOCK_FIELDS.TYPE_1 + slot);
      if (type === 0) continue;
      keys.push({
        type,
        index: lock.table.uint32(row, LOCK_FIELDS.INDEX_1 + slot),
        skill: lock.table.uint32(row, LOCK_FIELDS.SKILL_1 + slot),
      });
    }
    locks.set(id, { id, keys });
  }

  const lockTypeNameZh = new Map<number, string>();
  for (let row = 0; row < lockType.table.rowCount; row++) {
    const name = lockType.table.string(row, LOCK_TYPE_FIELDS.NAME_ZH_CN).trim();
    if (name) lockTypeNameZh.set(lockType.table.uint32(row, LOCK_TYPE_FIELDS.ID), name);
  }

  // 指纹列宽 64，两个文件各取前 10 位十六进制
  return {
    locks,
    lockTypeNameZh,
    dbcFingerprint: `LK:${lock.fingerprint.slice(0, 10)},LT:${lockType.fingerprint.slice(0, 10)}`,
  };
}
