import {
  MOUNT_SOURCE_TYPE_MASKS,
  getItemSide,
  type MountListQuery,
  type MountSort,
  type MountSummary,
  type PaginatedResult,
} from '@acore-wowdb/shared';
import { sql } from 'kysely';

import { getDb } from '../db/kysely.js';
import { keywordCondition, paginateQuery, sideCondition, visibleOnly } from './sql-helpers.js';

const visibleMount = visibleOnly('mount');

export interface MountRow {
  readonly spell_id: number;
  readonly name_zh: string;
  readonly name_en: string;
  readonly icon: string;
  readonly mount_type: MountSummary['mountType'];
  readonly source_mask: number;
  readonly speed_ground: number;
  readonly speed_flying: number;
  readonly cu_flags: number;
  readonly item_id: number | null;
  readonly item_name_zh: string | null;
  readonly item_name_en: string | null;
  readonly item_quality: number | null;
  readonly item_race_mask: number | null;
  readonly creature_id: number | null;
  readonly creature_name_zh: string | null;
}

export function toMountSummary(row: MountRow): MountSummary {
  return {
    spellId: row.spell_id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    icon: row.icon,
    mountType: row.mount_type,
    speedGround: row.speed_ground,
    speedFlying: row.speed_flying,
    sourceMask: row.source_mask,
    // 无缰绳物品的坐骑（成就 / 任务奖励）无从判断阵营，按两者皆可展示
    side: row.item_race_mask === null ? 'both' : getItemSide(row.item_race_mask),
    itemId: row.item_id,
    itemNameZh: row.item_name_zh ?? '',
    itemNameEn: row.item_name_en ?? '',
    itemQuality: row.item_quality ?? -1,
    creatureId: row.creature_id,
    creatureNameZh: row.creature_name_zh ?? '',
    cuFlags: row.cu_flags,
  };
}

const MOUNT_COLUMNS = [
  'mount.spell_id',
  'mount.name_zh',
  'mount.name_en',
  'mount.icon',
  'mount.mount_type',
  'mount.source_mask',
  'mount.speed_ground',
  'mount.speed_flying',
  'mount.cu_flags',
  'item.id as item_id',
  'item.name_zh as item_name_zh',
  'item.name_en as item_name_en',
  'item.quality as item_quality',
  'item.allowable_race_mask as item_race_mask',
  'creature.id as creature_id',
  'creature.name_zh as creature_name_zh',
] as const;

export async function listMounts(query: MountListQuery): Promise<PaginatedResult<MountSummary>> {
  const db = getDb();
  let base = db
    .selectFrom('wowdb_mounts as mount')
    .leftJoin('wowdb_items as item', 'item.id', 'mount.item_id')
    .leftJoin('wowdb_creatures as creature', 'creature.id', 'mount.creature_id')
    .where(visibleMount);

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    base = base.where((eb) =>
      keywordCondition(eb, keyword, ['mount.name_zh', 'mount.name_en'], 'mount.spell_id'),
    );
  }

  if (query.mountType !== undefined) base = base.where('mount.mount_type', '=', query.mountType);
  if (query.sourceType !== undefined) {
    const sourceMask = MOUNT_SOURCE_TYPE_MASKS[query.sourceType];
    base = base.where(sql<boolean>`(mount.source_mask & ${sourceMask}) <> 0`);
  }
  if (query.side !== undefined) {
    base = base.where(
      sideCondition(query.side, {
        column: 'item.allowable_race_mask',
        nullColumn: 'mount.item_id',
      }),
    );
  }

  const speed = sql<number>`GREATEST(mount.speed_ground, mount.speed_flying)`;
  const orderBy: Record<MountSort, () => typeof base> = {
    id: () => base.orderBy('mount.spell_id', 'asc'),
    '-id': () => base.orderBy('mount.spell_id', 'desc'),
    name: () => base.orderBy('mount.name_zh', 'asc').orderBy('mount.spell_id', 'asc'),
    '-name': () => base.orderBy('mount.name_zh', 'desc').orderBy('mount.spell_id', 'asc'),
    speed: () => base.orderBy(speed, 'asc').orderBy('mount.spell_id', 'asc'),
    '-speed': () => base.orderBy(speed, 'desc').orderBy('mount.spell_id', 'asc'),
  };

  const dataQuery = orderBy[query.sort]().select([...MOUNT_COLUMNS]);

  return paginateQuery(dataQuery, query, (rows) => rows.map(toMountSummary));
}

export interface MountLookup {
  readonly itemId?: number;
  readonly spellId?: number;
}

/** get_mount 定位：按 spellId 或缰绳 itemId 取坐骑行（直达详情不禁用隐藏行） */
export async function findMountRow(lookup: MountLookup): Promise<MountRow | null> {
  let qb = getDb()
    .selectFrom('wowdb_mounts as mount')
    .leftJoin('wowdb_items as item', 'item.id', 'mount.item_id')
    .leftJoin('wowdb_creatures as creature', 'creature.id', 'mount.creature_id')
    .select([...MOUNT_COLUMNS]);
  if (lookup.spellId !== undefined) {
    qb = qb.where('mount.spell_id', '=', lookup.spellId);
  } else if (lookup.itemId !== undefined) {
    qb = qb.where('mount.item_id', '=', lookup.itemId);
  }
  const row = await qb.orderBy('mount.spell_id', 'asc').executeTakeFirst();
  return row ?? null;
}
