import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  questDetailJsonSchema,
  spellDetailJsonSchema,
  tooltipPayloadSchema,
  type ItemDetail,
  type NpcDetail,
  type ObjectDetail,
  type QuestDetail,
  type SpellDetail,
  type TooltipLine,
} from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import { LruCache } from './cache.service.js';
import {
  TOOLTIP_BATCH_MAX_KEYS,
  buildItemTooltipPayload,
  buildNpcTooltipPayload,
  buildObjectTooltipPayload,
  buildQuestTooltipPayload,
  buildSpellTooltipPayload,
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
    side: 0,
    spawnZones: [],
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
      factionNameZh: '',
      reaction: { alliance: 'neutral', horde: 'neutral' },
    },
    model: null,
    previews: [],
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

  it('当 NPC 带阵营与单侧敌对反应时应追加阵营行与红色反应行', () => {
    const base = makeNpc().detail;
    const payload = buildNpcTooltipPayload(
      makeNpc({
        detail: {
          ...base,
          factionNameZh: '暴风城',
          reaction: { alliance: 'friendly', horde: 'hostile' },
        },
      }),
      'https://db.example.com/',
    );

    expect(payload.lines).toContainEqual({ text: '阵营：暴风城', color: '#ffffff' });
    expect(payload.lines).toContainEqual({ text: '对联盟 友善 / 对部落 敌对', color: '#ff2020' });
  });

  it('当 NPC 对双方均中立时应只输出阵营行而不输出反应行', () => {
    const payload = buildNpcTooltipPayload(
      makeNpc({ detail: { ...makeNpc().detail, factionNameZh: '塞纳里奥议会' } }),
      'https://db.example.com/',
    );

    expect(payload.lines).toContainEqual({ text: '阵营：塞纳里奥议会', color: '#ffffff' });
    expect(payload.lines.some((line) => line.text.startsWith('对联盟'))).toBe(false);
  });

  it('当 NPC 对双方均友善时反应行应为绿色', () => {
    const payload = buildNpcTooltipPayload(
      makeNpc({
        detail: {
          ...makeNpc().detail,
          factionNameZh: '友方',
          reaction: { alliance: 'friendly', horde: 'friendly' },
        },
      }),
      'https://db.example.com/',
    );

    expect(payload.lines).toContainEqual({ text: '对联盟 友善 / 对部落 友善', color: '#1eff00' });
  });
});

function makeObject(overrides: Partial<ObjectDetail> = {}): ObjectDetail {
  return {
    id: 1731,
    nameZh: '铜矿脉',
    nameEn: 'Copper Vein',
    objectType: 3,
    displayId: 0,
    reqSkillId: 756,
    reqSkillValue: 0,
    zoneId: null,
    cuFlags: 0,
    zoneNameZh: '',
    zoneNameEn: '',
    detail: {
      faction: 0,
      flags: 0,
      minGold: 0,
      maxGold: 0,
      size: 1,
      data: [],
      iconName: '',
      castBarCaptionZh: '',
      lockId: 38,
      lootId: 0,
      reqSkillNameZh: '采矿',
    },
    ...overrides,
  };
}

describe('buildObjectTooltipPayload', () => {
  it('当物体为需采矿的矿脉时应输出类型行与不带等级的需求行', () => {
    const payload = buildObjectTooltipPayload(makeObject(), 'https://db.example.com/');

    expect(() => tooltipPayloadSchema.parse(payload)).not.toThrow();
    expect(payload.key).toBe('object:1731');
    expect(payload.entityType).toBe('object');
    expect(payload.quality).toBe(-1);
    expect(payload.url).toBe('https://db.example.com/object/1731');
    expect(payload.lines).toEqual([
      { text: '箱子', color: '#ffffff' },
      { text: '需要采矿', color: '#9d9d9d' },
    ]);
  });

  it('当物体带交互标题与开锁等级时应先输出金色标题并附等级', () => {
    const payload = buildObjectTooltipPayload(
      makeObject({
        nameZh: '铁质保险箱',
        reqSkillValue: 75,
        detail: { ...makeObject().detail, castBarCaptionZh: '上锁', reqSkillNameZh: '开锁' },
      }),
      'https://db.example.com/',
    );

    expect(payload.lines).toEqual([
      { text: '上锁', color: '#ffd100' },
      { text: '箱子', color: '#ffffff' },
      { text: '需要开锁（75）', color: '#9d9d9d' },
    ]);
  });

  it('当物体无需求时应只输出类型行', () => {
    const payload = buildObjectTooltipPayload(
      makeObject({ objectType: 19, detail: { ...makeObject().detail, reqSkillNameZh: '' } }),
      'https://db.example.com/',
    );

    expect(payload.lines).toEqual([{ text: '信箱', color: '#ffffff' }]);
  });
});

function makeQuest(overrides: Partial<QuestDetail> = {}): QuestDetail {
  return {
    id: 2744,
    titleZh: '消失的行动',
    titleEn: 'The Missing Diplomat',
    zoneOrSort: 15,
    zoneId: 15,
    zoneNameZh: '尘泥沼泽',
    zoneNameEn: 'Dustwallow Marsh',
    sortNameZh: '',
    questLevel: 40,
    minLevel: 35,
    questType: 0,
    typeNameZh: '',
    side: 3,
    isDaily: false,
    isWeekly: false,
    isRepeatable: false,
    exclusiveGroup: 0,
    rewardXp: 12000,
    rewardMoney: 6000,
    rewardItemCount: 0,
    choiceItemCount: 0,
    detail: questDetailJsonSchema.parse({
      method: 1,
      text: { zh: { objectives: '前往$B塔中$B找到纳伽' }, en: {} },
      requirements: {},
      objectives: [],
      repRewards: [],
      itemDrops: [],
      rewardItems: [],
      choiceItems: [],
      poi: [],
      rewards: {
        moneyBase: 0,
        moneyDifficulty: 0,
        moneyAtQuestLevel: 0,
        moneyMin: 0,
        moneyMax: 0,
        moneyMaxLevel: 0,
        displaySpellId: 0,
        spellCastId: 0,
        honorKills: 0,
        honorAddition: 0,
        titleId: 0,
        bonusTalents: 0,
        arenaPoints: 0,
      },
    }),
    objectives: [],
    rewardItems: [],
    choiceItems: [],
    series: { prev: [], next: [] },
    counterpart: null,
    excluded: false,
    serverDisabled: false,
    providedBy: [],
    providedItem: null,
    turnedInBy: [],
    ...overrides,
  };
}

describe('buildQuestTooltipPayload', () => {
  it('当任务为双方可接的普通任务时应输出等级、需求等级与折叠变量后的目标文本', () => {
    const payload = buildQuestTooltipPayload(makeQuest(), 'https://db.example.com/');

    expect(() => tooltipPayloadSchema.parse(payload)).not.toThrow();
    expect(payload.key).toBe('quest:2744');
    expect(payload.entityType).toBe('quest');
    expect(payload.quality).toBe(-1);
    expect(payload.nameZh).toBe('消失的行动');
    expect(payload.url).toBe('https://db.example.com/quest/2744');
    expect(payload.lines).toEqual([
      { text: '等级 40', color: '#ffffff' },
      { text: '需要等级 35', color: '#9d9d9d' },
      { text: '前往 塔中 找到纳伽', color: '#ffffff' },
    ]);
  });

  it('当任务为联盟动态等级日常时应输出随玩家等级、阵营、类型与日常标记且不输出需求等级', () => {
    const base = makeQuest();
    const payload = buildQuestTooltipPayload(
      makeQuest({
        minLevel: 1,
        side: 1,
        isDaily: true,
        typeNameZh: '地下城',
        detail: {
          ...base.detail,
          levelDynamic: true,
          typeNameZh: '地下城',
          text: { ...base.detail.text, zh: { ...base.detail.text.zh, objectives: '' } },
        },
      }),
      'https://db.example.com/',
    );

    expect(payload.lines).toEqual([
      { text: '等级 随玩家等级', color: '#ffffff' },
      { text: '仅限联盟', color: '#ffffff' },
      { text: '类型：地下城', color: '#ffffff' },
      { text: '日常任务', color: '#ffffff' },
    ]);
  });

  it('当任务目标文本超过 160 字时应截断并追加省略号', () => {
    const base = makeQuest();
    const longText = '杀'.repeat(170);
    const payload = buildQuestTooltipPayload(
      makeQuest({
        detail: {
          ...base.detail,
          text: { ...base.detail.text, zh: { ...base.detail.text.zh, objectives: longText } },
        },
      }),
      'https://db.example.com/',
    );

    expect(payload.lines).toEqual([
      { text: '等级 40', color: '#ffffff' },
      { text: '需要等级 35', color: '#9d9d9d' },
      { text: `${'杀'.repeat(160)}…`, color: '#ffffff' },
    ]);
  });
});

function makeSpell(overrides: Partial<SpellDetail> = {}): SpellDetail {
  const detail = spellDetailJsonSchema.parse({
    powerType: 0,
    powerCost: 30,
    range: { minHostile: 0, maxHostile: 30, maxFriend: 30, flags: 0, nameZh: '中距离' },
  });
  return {
    id: 116,
    nameZh: '寒冰箭',
    nameEn: 'Frostbolt',
    rankZh: '等级 1',
    icon: 'spell_frost_frostbolt02',
    categoryType: 1,
    schoolMask: 16,
    mechanic: 0,
    dispelType: 0,
    spellLevel: 4,
    classMask: 128,
    skillLineId: 3,
    castTimeMs: 1500,
    cooldownMs: 0,
    durationMs: 0,
    isMount: false,
    trainingCost: null,
    cuFlags: 0,
    descriptionRawZh: '造成 $s1 点冰霜伤害。',
    descriptionParsedZh: '造成 20 点冰霜伤害。',
    auraParsedZh: '',
    detail,
    effects: [],
    reagents: [],
    previews: [],
    ...overrides,
  };
}

describe('buildSpellTooltipPayload', () => {
  it('当法术带等级、施法时间、法力消耗、距离与描述时应按顺序输出各行并生成站内 URL', () => {
    const payload = buildSpellTooltipPayload(makeSpell(), 'https://db.example.com/');

    expect(() => tooltipPayloadSchema.parse(payload)).not.toThrow();
    expect(payload).toMatchObject({
      key: 'spell:116',
      entityType: 'spell',
      quality: -1,
      nameZh: '寒冰箭',
      nameEn: 'Frostbolt',
      icon: 'spell_frost_frostbolt02',
      url: 'https://db.example.com/spell/116',
    });
    expect(payload.lines).toEqual([
      { text: '等级 1', color: '#ffd100' },
      { text: '1.5 秒施法时间', color: '#ffffff' },
      { text: '30法力值', color: '#ffffff' },
      { text: '30 码 (中距离)', color: '#ffffff' },
      { text: '造成 20 点冰霜伤害。', color: '#ffffff' },
    ]);
  });

  it('当法术引导且无距离、隐藏冷却时应输出需引导并跳过距离与冷却行且追加金色光环文本', () => {
    const base = makeSpell();
    const detail = {
      ...base.detail,
      channeled: true,
      hidesCooldown: true,
      range: null,
    };
    const payload = buildSpellTooltipPayload(
      makeSpell({
        rankZh: '',
        castTimeMs: 0,
        cooldownMs: 60000,
        descriptionParsedZh: '',
        auraParsedZh: '每 2 秒恢复 10 点法力值。',
        detail,
        effects: [],
      }),
      'https://db.example.com/',
    );

    expect(() => tooltipPayloadSchema.parse(payload)).not.toThrow();
    expect(payload.lines).toEqual([
      { text: '需引导', color: '#ffffff' },
      { text: '30法力值', color: '#ffffff' },
      { text: '每 2 秒恢复 10 点法力值。', color: '#ffd100' },
    ]);
  });

  it('当法术有冷却且未隐藏时应输出冷却行', () => {
    const payload = buildSpellTooltipPayload(
      makeSpell({
        castTimeMs: 0,
        cooldownMs: 60000,
        descriptionParsedZh: '',
        detail: { ...makeSpell().detail, range: null },
      }),
      'https://db.example.com/',
    );

    expect(payload.lines).toContainEqual({ text: '1 分钟冷却时间', color: '#ffffff' });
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
    ['ID 超出安全整数范围', 'item:99999999999999999999'],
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
