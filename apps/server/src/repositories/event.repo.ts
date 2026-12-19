import type { EventsTable } from '@acore-wowdb/db';
import {
  eventDetailJsonSchema,
  type EventListQuery,
  type EventSummary,
  type PaginatedResult,
} from '@acore-wowdb/shared';
import type { Selectable } from 'kysely';

import { getDb } from '../db/kysely.js';
import { keywordCondition, paginateQuery, parseJsonLoose } from './sql-helpers.js';

export type EventRow = Selectable<EventsTable>;

export function toEventSummary(row: EventRow): EventSummary {
  return {
    id: row.id,
    holidayId: row.holiday_id,
    nameZh: row.name_zh,
    nameEn: row.name_en,
    descriptionZh: row.description_zh,
    icon: row.icon,
    detail: eventDetailJsonSchema.parse(parseJsonLoose(row.detail_json) ?? {}),
  };
}

export async function listEvents(query: EventListQuery): Promise<PaginatedResult<EventSummary>> {
  let base = getDb().selectFrom('wowdb_events as event');

  if (query.q && query.q.length > 0) {
    const keyword = query.q;
    base = base.where((eb) =>
      keywordCondition(eb, keyword, ['event.name_zh', 'event.name_en'], 'event.id'),
    );
  }

  const dataQuery = base.selectAll('event').orderBy('event.id', 'asc');

  return paginateQuery(dataQuery, query, (rows) => rows.map(toEventSummary));
}

export async function findEventById(id: number): Promise<EventRow | null> {
  return (
    (await getDb()
      .selectFrom('wowdb_events')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst()) ?? null
  );
}
