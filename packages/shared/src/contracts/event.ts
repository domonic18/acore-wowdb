import { z } from 'zod';

import { paginationQuerySchema } from './common.js';

export const eventListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
});
export type EventListQuery = z.infer<typeof eventListQuerySchema>;

const nonNegative = z.number().int().min(0);

/** wowdb_events.detail_json 的结构：game_event 排期原值，全部带默认值 */
export const eventDetailJsonSchema = z.object({
  /** 循环周期（秒）；0 表示一次性事件 */
  occurrenceSec: nonNegative.default(0),
  /** 单次持续时长（秒） */
  lengthSec: nonNegative.default(0),
  holidayStage: nonNegative.default(0),
  worldEvent: nonNegative.default(0),
  announce: nonNegative.default(0),
});
export type EventDetailJson = z.infer<typeof eventDetailJsonSchema>;

export const eventSummarySchema = z.object({
  id: z.number().int().positive(),
  holidayId: nonNegative,
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  descriptionZh: z.string().nullable(),
  icon: z.string(),
  detail: eventDetailJsonSchema,
});
export type EventSummary = z.infer<typeof eventSummarySchema>;

export const eventDetailSchema = eventSummarySchema;
export type EventDetail = z.infer<typeof eventDetailSchema>;
