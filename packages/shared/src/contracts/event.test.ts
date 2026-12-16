import { describe, expect, it } from 'vitest';

import {
  eventDetailJsonSchema,
  eventDetailSchema,
  eventListQuerySchema,
  eventSummarySchema,
} from './event.js';

const SUMMARY = {
  id: 1,
  holidayId: 141,
  nameZh: '新春佳节',
  nameEn: 'Lunar Festival',
  descriptionZh: null,
  icon: 'calendar_lunarfestival',
  detail: { occurrenceSec: 0, lengthSec: 0, holidayStage: 0, worldEvent: 0, announce: 0 },
};

describe('eventListQuerySchema', () => {
  it('当入参为空时应套用分页默认值', () => {
    expect(eventListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('当 q 超长时应拒绝', () => {
    expect(eventListQuerySchema.safeParse({ q: 'x'.repeat(51) }).success).toBe(false);
  });
});

describe('eventSummarySchema', () => {
  it('当只给必填字段时应补齐默认值', () => {
    const parsed = eventSummarySchema.parse({ ...SUMMARY, nameEn: undefined });
    expect(parsed.nameEn).toBe('');
    expect(eventDetailSchema.safeParse(parsed).success).toBe(true);
  });

  it('当 detail_json 为空对象时应补齐全部默认值', () => {
    expect(eventDetailJsonSchema.parse({ unknown: 1 })).toEqual({
      occurrenceSec: 0,
      lengthSec: 0,
      holidayStage: 0,
      worldEvent: 0,
      announce: 0,
    });
  });

  it('当 occurrenceSec 为负数时应拒绝', () => {
    expect(eventDetailJsonSchema.safeParse({ occurrenceSec: -1 }).success).toBe(false);
  });

  it.each([
    ['nameZh 为空', { ...SUMMARY, nameZh: '' }],
    ['holidayId 为负数', { ...SUMMARY, holidayId: -1 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(eventSummarySchema.safeParse(input).success).toBe(false);
  });
});
