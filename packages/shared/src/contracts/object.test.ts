import { describe, expect, it } from 'vitest';

import { objectDetailJsonSchema, objectListQuerySchema, objectSummarySchema } from './object.js';

const MINIMAL = {
  id: 1731,
  nameZh: '密封的箱子',
  objectType: 3,
  displayId: 3098,
  reqSkillId: 0,
  reqSkillValue: 0,
  zoneId: null,
  cuFlags: 0,
};

describe('objectListQuerySchema', () => {
  it('当入参为空时应套用分页与排序默认值', () => {
    expect(objectListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
  });

  it('当 type 越界时应拒绝', () => {
    expect(objectListQuerySchema.safeParse({ type: 36 }).success).toBe(false);
  });

  it('当 type 为空串时应视为未传', () => {
    expect(objectListQuerySchema.parse({ type: '' }).type).toBeUndefined();
  });

  it('当 sort 不在枚举内时应拒绝', () => {
    expect(objectListQuerySchema.safeParse({ sort: 'type' }).success).toBe(false);
  });

  it('当传入需求技能 ID 时应保留为整数筛选值（含 0 号容器）', () => {
    expect(objectListQuerySchema.parse({ reqSkillId: '182' }).reqSkillId).toBe(182);
    expect(objectListQuerySchema.parse({ reqSkillId: '0' }).reqSkillId).toBe(0);
    expect(() => objectListQuerySchema.parse({ reqSkillId: '1001' })).toThrow();
  });
});

describe('objectSummarySchema / objectDetailJsonSchema', () => {
  it('当只给必填字段时应补齐英文名默认值', () => {
    expect(objectSummarySchema.parse(MINIMAL).nameEn).toBe('');
  });

  it.each([
    ['objectType 越界', { ...MINIMAL, objectType: 36 }],
    ['nameZh 为空', { ...MINIMAL, nameZh: '' }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(objectSummarySchema.safeParse(input).success).toBe(false);
  });

  it('当 detail_json 为空对象时应补齐默认值', () => {
    const parsed = objectDetailJsonSchema.parse({});
    expect(parsed.size).toBe(1);
    expect(parsed.data).toEqual([]);
    expect(parsed.reqSkillNameZh).toBe('');
  });

  it('当 data 含负数（Data1 = -1 表示无掉落）时应保留', () => {
    expect(objectDetailJsonSchema.parse({ data: [-1] }).data).toEqual([-1]);
  });

  it('当 data 含非整数时应拒绝', () => {
    expect(objectDetailJsonSchema.safeParse({ data: [1.5] }).success).toBe(false);
  });

  it('当 data 超过 10 个槽位时应拒绝', () => {
    expect(objectDetailJsonSchema.safeParse({ data: new Array(11).fill(0) }).success).toBe(false);
  });
});
