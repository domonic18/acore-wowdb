import type { ObjectsTable } from '@acore-wowdb/db';
import {
  objectDetailJsonSchema,
  type ObjectDetail,
  type ObjectListQuery,
  type ObjectSort,
  type ObjectSummary,
  type PaginatedResult,
} from '@acore-wowdb/shared';
import type { Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { keywordCondition, paginateQuery, parseJsonColumn, visibleOnly } from './sql-helpers.js';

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
  let base = db.selectFrom('wowdb_objects').where(visibleOnly());

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    base = base.where((eb) => keywordCondition(eb, keyword, ['name_zh', 'name_en'], 'id'));
  }

  if (query.type !== undefined) base = base.where('object_type', '=', query.type);
  if (query.reqSkillId !== undefined) {
    base = base.where('req_skill_id', '=', query.reqSkillId);
  }

  const sortSpec = SORT_COLUMNS[query.sort];

  let dataQuery = base.selectAll().orderBy(sortSpec.column, sortSpec.direction);
  if (sortSpec.column !== 'id') {
    dataQuery = dataQuery.orderBy('id', 'asc');
  }

  return paginateQuery(dataQuery, query, (rows) => rows.map(toObjectSummary));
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
