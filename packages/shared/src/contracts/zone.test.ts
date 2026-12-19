import { describe, expect, it } from 'vitest';

import {
  zoneCreatureSchema,
  zoneDetailJsonSchema,
  zoneDetailSchema,
  zoneListQuerySchema,
  zoneSummarySchema,
} from './zone.js';

const MINIMAL = {
  id: 12,
  nameZh: '艾尔文森林',
  parentId: null,
  mapId: 0,
  zoneType: 'outdoor' as const,
  continentId: 0,
  minLevel: 3,
  maxLevel: 12,
  floorCount: 1,
  expansion: 0,
};

describe('zoneListQuerySchema', () => {
  it('当入参为空时应套用分页与排序默认值', () => {
    expect(zoneListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: 'id' });
  });

  it('当 topOnly 为 "false" 时应解析为 false 而不是 true', () => {
    expect(zoneListQuerySchema.parse({ topOnly: 'false' }).topOnly).toBe(false);
    expect(zoneListQuerySchema.parse({ topOnly: '' }).topOnly).toBeUndefined();
  });

  it('当传入 mapId 时应保留（大陆菜单用 0/1/530/571）', () => {
    expect(zoneListQuerySchema.parse({ mapId: '0' }).mapId).toBe(0);
    expect(zoneListQuerySchema.parse({ mapId: '571', topOnly: 'true' })).toMatchObject({
      mapId: 571,
      topOnly: true,
    });
    expect(zoneListQuerySchema.parse({ mapId: '' }).mapId).toBeUndefined();
    expect(zoneListQuerySchema.safeParse({ mapId: 65536 }).success).toBe(false);
  });

  it.each([
    ['type 不在枚举内', { type: 'city' }],
    ['expansion 越界', { expansion: 3 }],
    ['parent 为 0', { parent: 0 }],
    ['sort 不在枚举内', { sort: 'quality' }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(zoneListQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('zoneSummarySchema / zoneDetailSchema', () => {
  it('当只给必填字段时应补齐英文名默认值', () => {
    expect(zoneSummarySchema.parse(MINIMAL)).toMatchObject({ nameEn: '', zoneType: 'outdoor' });
  });

  it.each([
    ['zoneType 不在枚举内', { ...MINIMAL, zoneType: 'city' }],
    ['expansion 越界', { ...MINIMAL, expansion: 3 }],
    ['parentId 为 0（应使用 null）', { ...MINIMAL, parentId: 0 }],
    ['nameZh 为空', { ...MINIMAL, nameZh: '' }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(zoneSummarySchema.safeParse(input).success).toBe(false);
  });

  it('当详情含 detail 与父区域名时应解析成功', () => {
    const parsed = zoneDetailSchema.parse({
      ...MINIMAL,
      parentNameZh: '',
      parentNameEn: '',
      mapNameZh: '东部王国',
      childCount: 4,
      detail: { areaLevel: 10, entranceMap: null },
    });
    expect(parsed.detail.entranceMap).toBeNull();
    expect(parsed.detail.hasMapTexture).toBe(false);
  });

  it('当 detail_json 为空对象时应补齐全部默认值', () => {
    const parsed = zoneDetailJsonSchema.parse({});
    expect(parsed.areaLevel).toBe(-1);
    expect(parsed.entranceX).toBeNull();
    expect(parsed.hasMapTexture).toBe(false);
  });

  it('当 detail_json 含未知键时应忽略', () => {
    expect(zoneDetailJsonSchema.parse({ areaBit: 126, unknown: 1 }).areaBit).toBe(126);
  });

  it('当 detail_json 含 WMA 投影边界与楼层包围盒时应保留', () => {
    const parsed = zoneDetailJsonSchema.parse({
      worldMapAreaIds: [12, 13],
      bounds: { xMin: -100, xMax: 2000, yMin: -500, yMax: 1500 },
      floorBounds: [{ floor: 1, xMin: 0, xMax: 100, yMin: 0, yMax: 100 }],
    });
    expect(parsed.worldMapAreaIds).toEqual([12, 13]);
    expect(parsed.bounds?.xMax).toBe(2000);
    expect(parsed.floorBounds[0]?.floor).toBe(1);
    expect(() =>
      zoneDetailJsonSchema.parse({
        floorBounds: [{ floor: 0, xMin: 0, xMax: 1, yMin: 0, yMax: 1 }],
      }),
    ).toThrow();
  });

  it('当 detail_json 缺投影字段时应补空默认值', () => {
    const parsed = zoneDetailJsonSchema.parse({});
    expect(parsed.worldMapAreaIds).toEqual([]);
    expect(parsed.bounds).toBeNull();
    expect(parsed.floorBounds).toEqual([]);
  });

  it('当未传 disabled 时应补 false / null 默认值', () => {
    expect(zoneSummarySchema.parse(MINIMAL).disabled).toBe(false);
    expect(zoneDetailJsonSchema.parse({}).disabled).toBeNull();
  });

  it('当 disabled 为布尔或禁用详情对象时应解析成功', () => {
    expect(zoneSummarySchema.parse({ ...MINIMAL, disabled: true }).disabled).toBe(true);
    const parsed = zoneDetailJsonSchema.parse({
      disabled: { sources: ['disables', 'keepout'], modes: [1, 2], comment: '测试中' },
    });
    expect(parsed.disabled?.sources).toEqual(['disables', 'keepout']);
    expect(parsed.disabled?.modes).toEqual([1, 2]);
  });

  it.each([['disabled 为数字而非布尔', { ...MINIMAL, disabled: 1 }]])(
    '当 %s 时应拒绝',
    (_case, input) => {
      expect(zoneSummarySchema.safeParse(input).success).toBe(false);
    },
  );

  it.each([
    ['sources 为空数组', { disabled: { sources: [], modes: [], comment: '' } }],
    ['sources 不在枚举内', { disabled: { sources: ['gm'], modes: [], comment: '' } }],
    ['modes 含 0', { disabled: { sources: ['disables'], modes: [0], comment: '' } }],
  ])('当 detail_json 的 %s 时应拒绝', (_case, input) => {
    expect(zoneDetailJsonSchema.safeParse(input).success).toBe(false);
  });
});

describe('zoneCreatureSchema', () => {
  const row = {
    id: 197,
    nameZh: '麦克布莱德',
    minLevel: 5,
    maxLevel: 5,
    rankType: 0,
    isBoss: false,
    spawnCount: 3,
  };

  it('当区域生物行字段齐全时应解析成功', () => {
    expect(zoneCreatureSchema.parse(row).spawnCount).toBe(3);
  });

  it('当 spawnCount 为 0 时应拒绝', () => {
    expect(zoneCreatureSchema.safeParse({ ...row, spawnCount: 0 }).success).toBe(false);
  });
});
