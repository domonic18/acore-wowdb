import type { ObjectsTable } from '@acore-wowdb/db';
import {
  CU_FLAGS,
  objectDetailJsonSchema,
  type ObjectDetail,
  type ObjectListQuery,
  type ObjectSort,
  type ObjectSummary,
  type PaginatedResult,
} from '@acore-wowdb/shared';
import { sql, type Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { escapeLike, parseJsonColumn } from './item.repo.js';

export function toObjectSummary(row: Selectable<ObjectsTable>): ObjectSummary {
  return {
    id: row.id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    objectType: row.object_type,
    displayId: row.display_id,
    reqSkillId: row.req_skill_id,
    reqSkillValue: row.req_skill_value,
    zoneId: row.zone_id,
    cuFlags: row.cu_flags,
  };
}

export function toObjectDetail(
  row: Selectable<ObjectsTable>,
  zoneNameZh: string,
  zoneNameEn: string,
): ObjectDetail {
  return {
    ...toObjectSummary(row),
    zoneNameZh,
    zoneNameEn,
    detail: objectDetailJsonSchema.parse(parseJsonColumn(row.detail_json)),
  };
}

const SORT_COLUMNS: Record<ObjectSort, { column: keyof ObjectsTable; direction: 'asc' | 'desc' }> =
  {
    id: { column: 'id', direction: 'asc' },
    '-id': { column: 'id', direction: 'desc' },
    name: { column: 'name_zh', direction: 'asc' },
    '-name': { column: 'name_zh', direction: 'desc' },
  };

export async function listObjects(query: ObjectListQuery): Promise<PaginatedResult<ObjectSummary>> {
  const db = getDb();
  let base = db
    .selectFrom('wowdb_objects')
    .where(sql<boolean>`(cu_flags & ${CU_FLAGS.EXCLUDE_FOR_LISTVIEW}) = 0`);

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    const likePattern = `%${escapeLike(keyword)}%`;
    const numericId = /^\d+$/.test(keyword) ? Number(keyword) : null;
    base = base.where((eb) => {
      const conditions = [eb('name_zh', 'ilike', likePattern), eb('name_en', 'ilike', likePattern)];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        conditions.push(eb('id', '=', numericId));
      }
      return eb.or(conditions);
    });
  }

  if (query.type !== undefined) base = base.where('object_type', '=', query.type);
  if (query.reqSkillId !== undefined) {
    base = base.where('req_skill_id', '=', query.reqSkillId);
  }

  const sortSpec = SORT_COLUMNS[query.sort];
  const offset = (query.page - 1) * query.pageSize;

  let dataQuery = base.selectAll().orderBy(sortSpec.column, sortSpec.direction);
  if (sortSpec.column !== 'id') {
    dataQuery = dataQuery.orderBy('id', 'asc');
  }

  const [countRow, rows] = await Promise.all([
    base.select((eb) => eb.fn.countAll<number>().as('total')).executeTakeFirst(),
    dataQuery.limit(query.pageSize).offset(offset).execute(),
  ]);

  return {
    total: Number(countRow?.total ?? 0),
    page: query.page,
    pageSize: query.pageSize,
    items: rows.map(toObjectSummary),
  };
}

export async function findObjectById(id: number): Promise<ObjectDetail | null> {
  const row = await getDb()
    .selectFrom('wowdb_objects as object')
    .leftJoin('wowdb_zones as zone', 'zone.id', 'object.zone_id')
    .selectAll('object')
    .select(['zone.name_zh as zone_name_zh', 'zone.name_en as zone_name_en'])
    .where('object.id', '=', id)
    .executeTakeFirst();
  return row ? toObjectDetail(row, row.zone_name_zh ?? '', row.zone_name_en ?? '') : null;
}
