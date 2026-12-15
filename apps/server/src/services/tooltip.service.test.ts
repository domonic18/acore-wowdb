import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  tooltipPayloadSchema,
  type ItemDetail,
  type NpcDetail,
  type TooltipLine,
} from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { LruCache } from './cache.service.js';
import {
  TOOLTIP_BATCH_MAX_KEYS,
  buildItemTooltipPayload,
  buildNpcTooltipPayload,
  parseTooltipBatchKeys,
  type TooltipDynamicParams,
} from './tooltip.service.js';

interface TooltipFixtureCase {
  readonly name: string;
  readonly item: ItemDetail;
  readonly params?: TooltipDynamicParams;
  readonly expectedLines: TooltipLine[];
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const fixturePath = path.resolve(currentDir, '../../tests/fixtures/tooltip-payload-cases.json');
const fixtureCases = JSON.parse(readFileSync(fixturePath, 'utf8')) as TooltipFixtureCase[];

describe('buildItemTooltipPayload', () => {
  it.each(fixtureCases)('当拼装「$name」时应产出精确的结构化 Tooltip 行与 URL', (tc) => {
    const payload = buildItemTooltipPayload(tc.item, 'https://db.example.com/', tc.params);

    expect(() => tooltipPayloadSchema.parse(payload)).not.toThrow();
    expect(payload.key).toBe(`item:${tc.item.id}`);
    expect(payload.url).toBe(`https://db.example.com/item/${tc.item.id}`);
    expect(payload.lines).toEqual(tc.expectedLines);
  });
});

function makeNpc(overrides: Partial<NpcDetail> = {}): NpcDetail {
  return {
    id: 30641,
    nameZh: '辛达苟斯',
    nameEn: 'Sindragosa',
    subNameZh: '冰霜女王',
    subNameEn: 'The Frost Queen',
    icon: 'ability_boss_sindragosa',
    displayId: 30842,
    minLevel: 80,
    maxLevel: 83,
    rankType: 3,
    creatureType: 2,
    typeNameZh: '龙类',
    familyId: 0,
    familyNameZh: '',
    factionId: 14,
    npcFlags: 0x00000001 | 0x00000080,
    zoneId: 4812,
    baseCreatureId: null,
    difficultyIds: [],
    isBoss: true,
    cuFlags: 0,
    detail: {
      typeNameZh: '龙类',
      familyNameZh: '',
      unitClass: 1,
      unitFlags: 0,
      unitFlags2: 0,
      typeFlags: 4,
      flagsExtra: 0,
      lootId: 36497,
      pickpocketLootId: 0,
      skinLootId: 0,
      minGold: 0,
      maxGold: 0,
      healthModifier: 1250,
      manaModifier: 1,
      armorModifier: 1,
      damageModifier: 1,
      baseAttackTime: 2000,
      rangeAttackTime: 2000,
      speedWalk: 1,
      speedRun: 1,
    },
    ...overrides,
  };
}

describe('buildNpcTooltipPayload', () => {
  it('当 NPC 为世界首领且带称号 / 类型 / 职能时应产出着色行与站内 URL', () => {
    const payload = buildNpcTooltipPayload(makeNpc(), 'https://db.example.com/');

    expect(() => tooltipPayloadSchema.parse(payload)).not.toThrow();
    expect(payload.key).toBe('npc:30641');
    expect(payload.entityType).toBe('npc');
    expect(payload.quality).toBe(-1);
    expect(payload.url).toBe('https://db.example.com/npc/30641');
    expect(payload.lines).toEqual([
      { text: '冰霜女王', color: '#ffd100' },
      { text: '等级 80 - 83', color: '#ffffff' },
      { text: '世界首领', color: '#ff2020' },
      { text: '首领', color: '#ffd100' },
      { text: '类型：龙类', color: '#ffffff' },
      { text: '对话、商人', color: '#1eff00' },
    ]);
  });

  it('当 NPC 为无称号无职能的普通怪时应只保留等级行', () => {
    const payload = buildNpcTooltipPayload(
      makeNpc({
        subNameZh: '',
        rankType: 0,
        isBoss: false,
        typeNameZh: '',
        familyNameZh: '',
        npcFlags: 0,
        minLevel: 55,
        maxLevel: 55,
      }),
      'https://db.example.com/',
    );

    expect(payload.lines).toEqual([{ text: '等级 55', color: '#ffffff' }]);
  });

  it('当 NPC 带家族名时应追加家族行', () => {
    const payload = buildNpcTooltipPayload(
      makeNpc({ familyId: 1, familyNameZh: '狼', rankType: 1, isBoss: false }),
      'https://db.example.com/',
    );

    expect(payload.lines).toContainEqual({ text: '家族：狼', color: '#ffffff' });
    expect(payload.lines).toContainEqual({ text: '精英', color: '#ffd100' });
  });
});

describe('parseTooltipBatchKeys', () => {
  it('当输入合法且含重复键时应去重并返回解析结果', () => {
    expect(parseTooltipBatchKeys('item:49623, spell:42995, item:49623')).toEqual([
      { entityType: 'item', id: 49623 },
      { entityType: 'spell', id: 42995 },
    ]);
  });

  it.each([
    ['空字符串', '   '],
    ['格式非法', 'item-49623'],
    ['实体类型不支持', 'mount:123'],
    ['ID 为 0', 'item:0'],
    ['ID 为负数', 'item:-5'],
    [
      '超过单批 50 个上限',
      Array.from({ length: TOOLTIP_BATCH_MAX_KEYS + 1 }, (_, i) => `item:${i + 1}`).join(','),
    ],
  ])('当 keys 为%s时应抛出 AppError(BAD_REQUEST)', (_label, raw) => {
    expect(() => parseTooltipBatchKeys(raw)).toThrow();
  });
});

describe('LruCache', () => {
  it('当超出容量上限时应淘汰最久未访问条目', () => {
    const cache = new LruCache<string, number>(2);
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.get('a')).toBe(1);
    cache.set('c', 3);

    expect(cache.size).toBe(2);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });
});
