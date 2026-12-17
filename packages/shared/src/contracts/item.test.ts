import { describe, expect, it } from 'vitest';

import {
  itemContainedInSchema,
  itemDetailJsonSchema,
  itemListQuerySchema,
  itemSourceSchema,
  itemVendorSchema,
  itemSummarySchema,
} from './item.js';

const SUMMARY = {
  id: 49623,
  nameZh: '影之哀伤',
  nameEn: 'Shadowmourne',
  displayId: 63961,
  quality: 6,
  itemClass: 2,
  itemSubclass: 1,
  inventoryType: 17,
  itemLevel: 284,
  requiredLevel: 80,
  bonding: 1,
  allowableClassMask: -1,
  allowableRaceMask: -1,
  itemSetId: null,
  sourceMask: 1,
  armor: 0,
  dps: 205.45,
  delay: 3700,
  stats: {
    str: 223,
    agi: 0,
    sta: 198,
    int: 0,
    spi: 0,
    sp: 0,
    ap: 0,
    crit: 0,
    haste: 0,
    hit: 0,
    arp: 0,
    resil: 0,
  },
  cuFlags: 0,
};

describe('itemListQuerySchema', () => {
  it('当未传任何筛选参数时应套用默认分页与默认排序', () => {
    expect(itemListQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, sort: '-ilvl' });
  });

  it('当传入字符串数字时应强制转换并保留筛选值', () => {
    expect(
      itemListQuerySchema.parse({
        class: '4',
        subclass: '4',
        quality: '4',
        minIlvl: '200',
        maxIlvl: '284',
        slot: '1',
        bonding: '1',
        q: '  头盔 ',
      }),
    ).toEqual({
      page: 1,
      pageSize: 20,
      sort: '-ilvl',
      class: 4,
      subclass: [4],
      quality: [4],
      minIlvl: 200,
      maxIlvl: 284,
      slot: [1],
      bonding: 1,
      q: '头盔',
    });
  });

  it('当品质 / 槽位以 CSV 或重复参数传入时应去重解析为多选数组', () => {
    expect(itemListQuerySchema.parse({ quality: '4,5,4,', slot: ['1', '2'] })).toMatchObject({
      quality: [4, 5],
      slot: [1, 2],
    });
    expect(itemListQuerySchema.parse({ quality: ['', ','] }).quality).toBeUndefined();
  });

  it('当子类以 CSV 多选并带雕文类型时应去重解析为数组', () => {
    expect(itemListQuerySchema.parse({ class: '2', subclass: '15,13,0,4,7,15' }).subclass).toEqual([
      15, 13, 0, 4, 7,
    ]);
    expect(itemListQuerySchema.parse({ glyphType: '2' }).glyphType).toBe(2);
    expect(itemListQuerySchema.parse({ subclass: '' }).subclass).toBeUndefined();
  });

  it('当传入需求等级区间与阵营时应保留筛选值', () => {
    expect(
      itemListQuerySchema.parse({ minReqLevel: '60', maxReqLevel: '70', side: 'horde' }),
    ).toMatchObject({ minReqLevel: 60, maxReqLevel: 70, side: 'horde' });
  });

  it('当筛选参数为空串时应视为未传而不是强转成 0', () => {
    expect(itemListQuerySchema.parse({ class: '', quality: '', slot: '' })).toEqual({
      page: 1,
      pageSize: 20,
      sort: '-ilvl',
    });
  });

  it.each([
    ['class 超出 0–16', { class: 17 }],
    ['slot 超出 0–28', { slot: 29 }],
    ['slot 多选含越界值', { slot: '1,29' }],
    ['quality 超出 0–7', { quality: 8 }],
    ['quality 多选含越界值', { quality: '4,8' }],
    ['subclass 多选含越界值', { subclass: '15,32' }],
    ['glyphType 超出 1–2', { glyphType: 3 }],
    ['side 不在白名单', { side: 'neutral' }],
    ['minReqLevel 超出 0–80', { minReqLevel: 81 }],
    ['sort 非白名单', { sort: 'name_zh; DROP TABLE' }],
    ['q 超过 50 字', { q: 'a'.repeat(51) }],
    ['pageSize 超过 50', { pageSize: 51 }],
  ])('当 %s 时应校验失败', (_case, query) => {
    expect(() => itemListQuerySchema.parse(query)).toThrow();
  });
});

describe('itemSummarySchema', () => {
  it('当字段完整且非武器 dps 为 null 时应解析通过', () => {
    const parsed = itemSummarySchema.parse({ ...SUMMARY, dps: null, inventoryType: 5 });
    expect(parsed.dps).toBeNull();
    expect(parsed.icon).toBe('');
    expect(parsed.nameEn).toBe('Shadowmourne');
  });

  it.each([
    ['quality 超出 0–7', { quality: 9 }],
    ['id 为 0', { id: 0 }],
    ['nameZh 为空', { nameZh: '' }],
    ['stats 缺少字段', { stats: { str: 1 } }],
  ])('当 %s 时应校验失败', (_case, patch) => {
    expect(() => itemSummarySchema.parse({ ...SUMMARY, ...patch })).toThrow();
  });
});

describe('itemDetailJsonSchema', () => {
  it('当 detail_json 为空对象时应全部填充默认值', () => {
    expect(itemDetailJsonSchema.parse({})).toMatchObject({
      buyCount: 1,
      stackable: 1,
      sockets: [],
      spells: [],
      statList: [],
      weapon: null,
      resistances: null,
      requiredDisenchantSkill: -1,
    });
  });

  it('当含武器伤害 / 法术槽位 / 属性列表时应保留结构', () => {
    const parsed = itemDetailJsonSchema.parse({
      buyPrice: 0,
      sellPrice: 29029,
      maxDurability: 165,
      weapon: { damages: [{ min: 997, max: 1556, type: 0 }], delay: 3700 },
      spells: [
        {
          id: 71869,
          trigger: 2,
          charges: -1,
          ppmRate: 0,
          cooldown: -1,
          category: 0,
          categoryCooldown: -1,
        },
      ],
      statList: [
        { type: 4, value: 223 },
        { type: 7, value: 198 },
        { type: 38, value: 198 },
      ],
      sockets: [
        { color: 2, content: 0 },
        { color: 2, content: 0 },
        { color: 8, content: 0 },
      ],
    });
    expect(parsed.weapon?.damages[0]).toEqual({ min: 997, max: 1556, type: 0 });
    expect(parsed.spells[0]?.trigger).toBe(2);
    expect(parsed.statList).toHaveLength(3);
    expect(parsed.sockets).toHaveLength(3);
  });

  it.each([
    ['伤害学派超出 0–6', { weapon: { damages: [{ min: 1, max: 2, type: 7 }], delay: 1000 } }],
    ['属性槽位超过 10 个', { statList: Array.from({ length: 11 }, () => ({ type: 4, value: 1 })) }],
    ['法术槽位超过 5 个', { spells: Array.from({ length: 6 }, () => ({ id: 1 })) }],
    ['卖出价为负', { sellPrice: -1 }],
  ])('当 %s 时应校验失败', (_case, detail) => {
    expect(() => itemDetailJsonSchema.parse(detail)).toThrow();
  });
});

describe('itemSourceSchema', () => {
  const BASE_SOURCE = {
    sourceType: 'drop',
    refType: 'creature',
    refId: 36597,
    difficultyTag: '',
    zoneId: null,
    dropChance: 12.5,
  };
  const EXTRA = { refNameZh: '巫妖王', refNameEn: 'The Lich King', refLevel: 83 };
  const SOURCE = { ...BASE_SOURCE, ...EXTRA };

  it('当来源字段完整时应解析通过', () => {
    expect(itemSourceSchema.parse(SOURCE)).toEqual(SOURCE);
  });

  it('当缺省快照名称时应填充默认值', () => {
    expect(itemSourceSchema.parse(BASE_SOURCE)).toEqual({
      ...BASE_SOURCE,
      refNameZh: '',
      refNameEn: '',
      refLevel: 0,
    });
  });

  it.each([
    ['source_type 不在白名单', { sourceType: 'hack' }],
    ['drop_chance 超过 100', { dropChance: 100.5 }],
    ['drop_chance 为负', { dropChance: -0.1 }],
    ['ref_id 为 0', { refId: 0 }],
    ['ref_type 为空', { refType: '' }],
  ])('当 %s 时应校验失败', (_case, patch) => {
    expect(() => itemSourceSchema.parse({ ...SOURCE, ...patch })).toThrow();
  });
});

describe('itemVendorSchema / itemContainedInSchema', () => {
  const VENDOR = {
    creatureId: 5108,
    nameZh: '格兰达·狼心',
    zoneId: 2817,
    zoneNameZh: '晶歌森林',
    honorPoints: 0,
    arenaPoints: 0,
    reqArenaRating: 0,
    reqItems: [],
    maxCount: 0,
    incrTimeSec: 0,
    buyPrice: 1800,
  };

  it('当商人行字段齐全时应解析成功并补齐默认值', () => {
    const parsed = itemVendorSchema.parse(VENDOR);
    expect(parsed.nameEn).toBe('');
    expect(parsed.zoneId).toBe(2817);
    expect(parsed.zoneNameEn).toBe('');
    expect(itemVendorSchema.parse({ ...VENDOR, zoneNameEn: 'Crystalsong Forest' }).zoneNameEn).toBe(
      'Crystalsong Forest',
    );
  });

  it('当 reqItems 含代价物品时应保留', () => {
    const parsed = itemVendorSchema.parse({ ...VENDOR, reqItems: [{ itemId: 4306, count: 1 }] });
    expect(parsed.reqItems[0]?.itemId).toBe(4306);
  });

  it('当 creatureId 为 0 时应拒绝', () => {
    expect(itemVendorSchema.safeParse({ ...VENDOR, creatureId: 0 }).success).toBe(false);
  });

  const CONTAINER = {
    itemId: 208867,
    nameZh: '锁盒',
    quality: 1,
    itemLevel: 1,
    dropChance: 100,
    minCount: 1,
    maxCount: 1,
  };

  it('当容器行字段齐全时应解析成功并补齐默认值', () => {
    const parsed = itemContainedInSchema.parse(CONTAINER);
    expect(parsed.icon).toBe('');
    expect(parsed.nameEn).toBe('');
  });

  it('当 dropChance 越界时应拒绝', () => {
    expect(itemContainedInSchema.safeParse({ ...CONTAINER, dropChance: 101 }).success).toBe(false);
  });
});
