import { describe, expect, it } from 'vitest';

import {
  npcDetailJsonSchema,
  npcDropSchema,
  npcListQuerySchema,
  npcSpawnSchema,
  npcSummarySchema,
} from './creature.js';

describe('npcListQuerySchema', () => {
  it('当入参为空时应套用分页与排序默认值', () => {
    const parsed = npcListQuerySchema.parse({});
    expect(parsed).toEqual({ page: 1, pageSize: 20, sort: '-level' });
  });

  it.each([
    ['type', ''],
    ['rank', ''],
    ['minLevel', ''],
  ])('当 %s 为空串时应视为未传而不是 0', (key, value) => {
    const parsed = npcListQuerySchema.parse({ [key]: value });
    expect(parsed[key as keyof typeof parsed]).toBeUndefined();
  });

  it.each([
    ['true', true],
    ['1', true],
    ['false', false],
    ['0', false],
  ])('当 isBoss 为 %s 时应解析为 %s', (raw, expected) => {
    expect(npcListQuerySchema.parse({ isBoss: raw }).isBoss).toBe(expected);
  });

  it('当 isBoss 为非法字符串时应拒绝', () => {
    expect(npcListQuerySchema.safeParse({ isBoss: 'yes' }).success).toBe(false);
  });

  it.each([
    ['type 越界', { type: 14 }],
    ['rank 越界', { rank: 6 }],
    ['sort 不在枚举内', { sort: 'quality' }],
    ['pageSize 超过硬上限', { pageSize: 51 }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(npcListQuerySchema.safeParse(input).success).toBe(false);
  });
});

describe('npcSummarySchema', () => {
  const minimal = {
    id: 30641,
    nameZh: '守卫',
    displayId: null,
    minLevel: 1,
    maxLevel: 1,
    rankType: 0,
    creatureType: 0,
    familyId: 0,
    factionId: 0,
    npcFlags: 0,
    zoneId: null,
    baseCreatureId: null,
    isBoss: false,
    cuFlags: 0,
  };

  it('当只给必填字段时应补齐其余默认值', () => {
    const parsed = npcSummarySchema.parse(minimal);
    expect(parsed).toMatchObject({
      id: 30641,
      nameZh: '守卫',
      nameEn: '',
      subNameZh: '',
      subNameEn: '',
      icon: '',
      typeNameZh: '',
      familyNameZh: '',
      difficultyIds: [],
    });
  });

  it.each([
    ['id 非正整数', { ...minimal, id: 0 }],
    ['nameZh 为空', { ...minimal, nameZh: '' }],
    ['难度变体超过 3 个', { ...minimal, difficultyIds: [1, 2, 3, 4] }],
  ])('当 %s 时应拒绝', (_case, input) => {
    expect(npcSummarySchema.safeParse(input).success).toBe(false);
  });

  it.each([['rankType'], ['npcFlags'], ['displayId']])('当缺少 %s 时应拒绝', (key) => {
    const { [key]: _omitted, ...rest } = minimal as Record<string, unknown>;
    expect(npcSummarySchema.safeParse(rest).success).toBe(false);
  });
});

describe('npcDetailJsonSchema', () => {
  it('当 detail_json 为空对象时应补齐全部默认值', () => {
    const parsed = npcDetailJsonSchema.parse({});
    expect(parsed.typeNameZh).toBe('');
    expect(parsed.healthModifier).toBe(1);
    expect(parsed.speedRun).toBe(1);
    expect(parsed.lootId).toBe(0);
  });

  it('当 detail_json 含未知键时应忽略而不报错', () => {
    expect(npcDetailJsonSchema.parse({ lootId: 123, unknownKey: 'x' })).toMatchObject({
      lootId: 123,
    });
  });
});

describe('npcDropSchema / npcSpawnSchema', () => {
  it('当掉落行字段齐全时应解析成功', () => {
    const parsed = npcDropSchema.parse({
      itemId: 49623,
      nameZh: '霜之哀伤',
      quality: 6,
      itemLevel: 284,
      dropChance: 12.5,
      minCount: 1,
      maxCount: 1,
      lootMode: 1,
      isQuestRequired: false,
      referenceChain: null,
      conditionDesc: null,
    });
    expect(parsed.icon).toBe('');
    expect(parsed.dropChance).toBe(12.5);
  });

  it('当掉落概率越界时应拒绝', () => {
    expect(
      npcDropSchema.safeParse({
        itemId: 1,
        nameZh: 'x',
        quality: 1,
        itemLevel: 1,
        dropChance: 101,
        minCount: 1,
        maxCount: 1,
        lootMode: 1,
        isQuestRequired: false,
        referenceChain: null,
        conditionDesc: null,
      }).success,
    ).toBe(false);
  });

  it('当刷新点行字段齐全时应解析成功', () => {
    const parsed = npcSpawnSchema.parse({
      id: 1,
      guid: 100,
      mapId: 0,
      zoneId: null,
      floor: 0,
      worldX: -8949.95,
      worldY: -132.493,
      worldZ: 83.5312,
      respawnSec: 300,
      spawnMask: 1,
      phaseMask: 1,
    });
    expect(parsed.worldX).toBeCloseTo(-8949.95, 2);
  });

  it('当刷新点坐标为字符串时应拒绝', () => {
    expect(
      npcSpawnSchema.safeParse({
        id: 1,
        guid: 1,
        mapId: 0,
        zoneId: null,
        floor: 0,
        worldX: '-8949.95',
        worldY: 0,
        worldZ: 0,
        respawnSec: null,
        spawnMask: 1,
        phaseMask: 1,
      }).success,
    ).toBe(false);
  });
});
