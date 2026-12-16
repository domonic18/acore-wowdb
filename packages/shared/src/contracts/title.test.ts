import { describe, expect, it } from 'vitest';

import {
  titleDetailSchema,
  titleListQuerySchema,
  titleSourceJsonSchema,
  titleSummarySchema,
} from './title.js';

const SUMMARY = {
  id: 1,
  nameMaleZh: '列兵',
  nameFemaleZh: '列兵',
  nameEn: 'Private',
  side: 2,
};

describe('titleListQuerySchema', () => {
  it('当入参为空时应套用分页默认值', () => {
    expect(titleListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it.each([
    ['side 为 4', { side: 4 }],
    ['q 超长', { q: 'x'.repeat(51) }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(titleListQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('titleSummarySchema / titleDetailSchema', () => {
  it('当只给必填字段时应补齐英文名默认值', () => {
    const parsed = titleSummarySchema.parse({
      ...SUMMARY,
      nameEn: undefined,
      nameFemaleZh: undefined,
    });
    expect(parsed.nameEn).toBe('');
    expect(parsed.nameFemaleZh).toBe('');
  });

  it.each([
    ['nameMaleZh 为空', { ...SUMMARY, nameMaleZh: '' }],
    ['side 越界', { ...SUMMARY, side: 4 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(titleSummarySchema.safeParse(input).success).toBe(false);
  });

  it('当详情 source_json 为空对象时应补齐默认值', () => {
    const parsed = titleDetailSchema.parse({ ...SUMMARY, source: {} });
    expect(parsed.source).toEqual({ conditionId: 0, maskId: 0 });
  });

  it('当 source_json 含负数时应拒绝', () => {
    expect(titleSourceJsonSchema.safeParse({ conditionId: -1 }).success).toBe(false);
  });
});
