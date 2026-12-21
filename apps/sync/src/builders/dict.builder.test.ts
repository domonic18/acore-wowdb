import { describe, expect, it } from 'vitest';
import { CU_FLAGS } from '@acore-wowdb/shared';

import type { DictDbcTables, GameEventRow } from '../extractors/dict.extractor.js';
import type {
  LiveItemDetail,
  LiveSkillLineRef,
  LiveSpellRef,
} from '../extractors/live.extractor.js';
import { buildDictRecords } from './dict.builder.js';

function item(id: number, overrides: Partial<LiveItemDetail> = {}): LiveItemDetail {
  return {
    id,
    nameZh: `物品 ${id}`,
    nameEn: `Item ${id}`,
    icon: `inv_icon_${id}`,
    quality: 4,
    itemLevel: 200,
    requiredLevel: 80,
    inventoryType: 5,
    classMask: 0xffffffff,
    descriptionZh: `物品 ${id} 描述`,
    ...overrides,
  };
}

function spell(id: number, overrides: Partial<LiveSpellRef> = {}): LiveSpellRef {
  return {
    id,
    nameZh: `法术 ${id}`,
    nameEn: '',
    icon: `spell_icon_${id}`,
    descriptionZh: `法术 ${id} 描述`,
    ...overrides,
  };
}

const TABLES: DictDbcTables = {
  itemSets: [
    {
      id: 1,
      nameZh: '角斗士',
      itemIds: [1001, 1002, 9999],
      bonuses: [
        { threshold: 2, spellId: 5001 },
        { threshold: 4, spellId: 5999 },
      ],
      requiredSkillId: 0,
      requiredSkillLevel: 0,
    },
    {
      id: 2,
      nameZh: '血藤',
      itemIds: [],
      bonuses: [],
      requiredSkillId: 197,
      requiredSkillLevel: 1,
    },
    {
      id: 3,
      nameZh: '全缺',
      itemIds: [3001],
      bonuses: [],
      requiredSkillId: 0,
      requiredSkillLevel: 0,
    },
  ],
  // 本服 DBC 样本：3312 为普通加属性附魔、3741 为招架等级宝石（Src_itemID 42152，需珠宝加工 350）
  itemEnchants: [
    {
      id: 3312,
      nameZh: '+8 力量',
      gemItemId: null,
      effects: [{ effect: 5, pointsMin: 8, pointsMax: 8, arg: 4 }],
      reqSkillId: 0,
      reqSkillValue: 0,
    },
    {
      id: 3741,
      nameZh: '+34招架等级',
      gemItemId: 42152,
      effects: [{ effect: 5, pointsMin: 34, pointsMax: 34, arg: 14 }],
      reqSkillId: 755,
      reqSkillValue: 350,
    },
  ],
  achievementCategories: [
    { id: 81, parentId: null, nameZh: '光辉事迹', sortIndex: 0 },
    { id: 147, parentId: 81, nameZh: '声望', sortIndex: 2 },
  ],
  achievements: [
    {
      id: 10,
      faction: -1,
      mapId: -1,
      superceded: 9,
      descriptionZh: '完成光辉事迹',
      titleZh: '光辉事迹',
      categoryId: 81,
      points: 10,
      uiOrder: 1,
      flags: 0,
      rewardZh: '奖励：头衔',
      minimumCriteria: 0,
      sharesCriteria: 0,
      iconId: 3268,
    },
    {
      id: 11,
      faction: 1,
      mapId: 0,
      superceded: 0,
      descriptionZh: '死亡的总次数',
      titleZh: '',
      categoryId: 147,
      points: 0,
      uiOrder: 0,
      flags: 0x1,
      rewardZh: '',
      minimumCriteria: 0,
      sharesCriteria: 0,
      iconId: 777,
    },
    {
      id: 12,
      faction: 0,
      mapId: 531,
      superceded: 0,
      descriptionZh: '部落成就',
      titleZh: '为部落',
      categoryId: 147,
      points: 25,
      uiOrder: 3,
      flags: 0x2,
      rewardZh: '',
      minimumCriteria: 1,
      sharesCriteria: 0,
      iconId: 0,
    },
  ],
  achievementCriteria: [
    {
      id: 100,
      achievementId: 10,
      criteriaType: 6,
      assetId: 5001,
      quantity: 1,
      descriptionZh: '',
      orderIndex: 1,
    },
    {
      id: 101,
      achievementId: 4242,
      criteriaType: 6,
      assetId: 1,
      quantity: 1,
      descriptionZh: '孤儿',
      orderIndex: 1,
    },
  ],
  factions: [
    {
      id: 72,
      reputationListId: 19,
      parentFactionId: 469,
      nameZh: '暴风城',
      descriptionZh: '联盟主城',
      raceMasks: [1100, 690, 1, 0],
      classMasks: [0, 0, 0, 0],
      baseRepValues: [3100, -42000, 4000, 0],
      repFlags: [0, 0, 0, 0],
      spilloverRateIn: 0,
      spilloverRateOut: 0,
      spilloverMaxRankIn: 0,
      parentFactionCap: 0,
    },
    {
      id: 60,
      reputationListId: -1,
      parentFactionId: 0,
      nameZh: '纳迦',
      descriptionZh: '',
      raceMasks: [0, 0, 0, 0],
      classMasks: [0, 0, 0, 0],
      baseRepValues: [0, 0, 0, 0],
      repFlags: [0, 0, 0, 0],
      spilloverRateIn: 0.5,
      spilloverRateOut: 0,
      spilloverMaxRankIn: 0,
      parentFactionCap: 0,
    },
  ],
  titles: [
    { id: 1, conditionId: 0, nameMaleZh: '列兵 %s', nameFemaleZh: '', maskId: 0 },
    { id: 2, conditionId: 5, nameMaleZh: '囚犯', nameFemaleZh: '女囚', maskId: 15 },
  ],
  currencyTypes: [
    { id: 1, itemId: 44990, categoryId: 1 },
    { id: 2, itemId: 11111, categoryId: 24 },
    { id: 3, itemId: 22222, categoryId: 2 },
  ],
  currencyCategoryNames: new Map([
    [1, '玩家'],
    [2, '元老'],
  ]),
  holidays: [
    { id: 235, holidayNameId: 427, holidayDescriptionId: 428, textures: ['holiday_fireworks'] },
  ],
  holidayNames: new Map([[427, '焰火节']]),
  holidayDescriptions: new Map([[428, '庆祝焰火节']]),
  spellIcons: new Map([
    [3268, 'achievement_level_10'],
    [1, 'trade_engineering'],
  ]),
};

const EVENTS: readonly GameEventRow[] = [
  {
    eventEntry: 1,
    occurence: 5,
    length: 10,
    holiday: 235,
    holidayStage: 0,
    description: 'Fireworks',
    worldEvent: 0,
    announce: 1,
  },
  {
    eventEntry: 7,
    occurence: 0,
    length: 0,
    holiday: 0,
    holidayStage: 0,
    description: 'Darkmoon Faire',
    worldEvent: 0,
    announce: 0,
  },
];

const SKILL_LINES: readonly LiveSkillLineRef[] = [
  {
    id: 197,
    categoryId: 11,
    categoryNameZh: '专业',
    nameZh: '裁缝',
    nameEn: 'Tailoring',
    icon: 'trade_tailoring',
  },
  { id: 753, categoryId: null, categoryNameZh: '', nameZh: '种族骑术', nameEn: '', icon: '' },
];

function build() {
  const liveItems = new Map([1001, 1002, 44990, 22222].map((id) => [id, item(id)] as const));
  liveItems.set(1002, item(1002, { classMask: 1 | 2, itemLevel: 226 }));
  return buildDictRecords(TABLES, EVENTS, {
    liveItems,
    liveSpells: new Map([[5001, spell(5001)]]),
    liveSkillLines: SKILL_LINES,
  });
}

describe('buildDictRecords · 字典域', () => {
  it('当套装含不在线上的部件与加成时应只物化线上实体并推导类型 / 职业掩码 / 装等', () => {
    const result = build();
    expect(result.itemSets).toHaveLength(1);
    const set = result.itemSets[0]!;
    expect(set).toMatchObject({
      id: 1,
      name_zh: '角斗士',
      set_type: 'pvp',
      min_item_level: 200,
      max_item_level: 226,
      piece_count: 2,
    });
    // 一件全职业 + 一件限职业：全职业按位或后仍是全职业
    expect(set.class_mask).toBe(0xffffffff);
    expect(set.items_json).toEqual({
      requiredSkillId: 0,
      requiredSkillRank: 0,
      pieces: [
        expect.objectContaining({ itemId: 1001, nameZh: '物品 1001', itemLevel: 200 }),
        expect.objectContaining({ itemId: 1002, itemLevel: 226 }),
      ],
    });
    expect(set.bonuses_json).toEqual([
      {
        threshold: 2,
        spellId: 5001,
        spellNameZh: '法术 5001',
        spellNameEn: '',
        spellIcon: 'spell_icon_5001',
        spellDescriptionZh: '法术 5001 描述',
      },
    ]);
    expect(result.skipped).toMatchObject({
      emptyItemSets: 1,
      missingItemSets: 1,
      missingItemRefs: 2,
      missingBonusSpellRefs: 1,
    });
    const search = result.searchIndex.filter((row) => row.entity_type === 'item_set');
    expect(search).toEqual([
      expect.objectContaining({
        entity_id: 1,
        sub_text_zh: 'PvP 套装',
        icon: 'inv_icon_1001',
        item_level: 226,
      }),
    ]);
  });

  it('当套装部件全部限职业时应按位或且专业套装优先于名称规则', () => {
    const liveItems = new Map([
      [1001, item(1001, { classMask: 4 })],
      [1002, item(1002, { classMask: 8 })],
    ]);
    const tables: DictDbcTables = {
      ...TABLES,
      itemSets: [
        {
          id: 5,
          nameZh: '角斗士',
          itemIds: [1001, 1002],
          bonuses: [],
          requiredSkillId: 197,
          requiredSkillLevel: 300,
        },
      ],
    };
    const set = buildDictRecords(tables, [], {
      liveItems,
      liveSpells: new Map(),
      liveSkillLines: [],
    }).itemSets[0];
    expect(set?.class_mask).toBe(12);
    expect(set?.set_type).toBe('profession');
  });

  it('当组装物品附魔时应整表直落并保留宝石物品与效果槽位', () => {
    const result = build();
    expect(result.itemEnchants).toEqual([
      {
        id: 3312,
        name_zh: '+8 力量',
        name_en: '',
        gem_item_id: null,
        effects_json: [{ effect: 5, pointsMin: 8, pointsMax: 8, arg: 4 }],
        req_skill_id: 0,
        req_skill_value: 0,
      },
      {
        id: 3741,
        name_zh: '+34招架等级',
        name_en: '',
        gem_item_id: 42152,
        effects_json: [{ effect: 5, pointsMin: 34, pointsMax: 34, arg: 14 }],
        req_skill_id: 755,
        req_skill_value: 350,
      },
    ]);
    // 附魔表不依赖线上物品：宝石 42152 不在线上也不产生跳过计数
    expect(result.skipped).not.toHaveProperty('missingEnchantRefs');
  });

  it('当成就为计数器 / 无标题 / 有前置 / 有父分类时应分别落屏蔽位、描述回退、前置 ID 与父分类', () => {
    const result = build();
    expect(result.achievements).toEqual([
      expect.objectContaining({
        id: 10,
        name_zh: '光辉事迹',
        category_id: 81,
        parent_category_id: null,
        side: 3,
        icon: 'achievement_level_10',
        reward_zh: '奖励：头衔',
        prev_achievement_id: null,
        cu_flags: 0,
        detail_json: expect.objectContaining({ uiOrder: 1 }),
      }),
      expect.objectContaining({
        id: 11,
        name_zh: '死亡的总次数',
        category_id: 147,
        parent_category_id: 81,
        side: 1,
        icon: '',
        cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
      }),
      expect.objectContaining({
        id: 12,
        side: 2,
        icon: '',
        detail_json: expect.objectContaining({ instanceId: 531, minimumCriteria: 1 }),
      }),
    ]);
    expect(result.achievementCategories).toEqual([
      { id: 81, parent_id: null, name_zh: '光辉事迹', name_en: '', ui_order: 0 },
      { id: 147, parent_id: 81, name_zh: '声望', name_en: '', ui_order: 2 },
    ]);
    expect(result.achievementCriteria).toEqual([
      expect.objectContaining({ id: 100, achievement_id: 10 }),
    ]);
    expect(result.skipped.orphanCriteria).toBe(1);
    const hidden = result.searchIndex.filter(
      (row) => row.entity_type === 'achievement' && row.cu_flags !== 0,
    );
    expect(hidden.map((row) => row.entity_id)).toEqual([11]);
  });

  it('当 superceded 指向已有成就时应落为前置成就', () => {
    const tables: DictDbcTables = {
      ...TABLES,
      achievements: [
        { ...TABLES.achievements[0]!, id: 10, superceded: 12 },
        TABLES.achievements[2]!,
      ],
    };
    const result = buildDictRecords(tables, [], {
      liveItems: new Map(),
      liveSpells: new Map(),
      liveSkillLines: [],
    });
    expect(result.achievements[0]?.prev_achievement_id).toBe(12);
  });

  it('当阵营有声望条 / 无声望条时应分别落 RepList 分类并屏蔽无声望阵营', () => {
    const result = build();
    expect(result.factions).toEqual([
      expect.objectContaining({
        id: 72,
        parent_faction_id: null,
        side: 1,
        category_id: 19,
        description_zh: '联盟主城',
        detail_json: expect.objectContaining({
          reputationListId: 19,
          raceMasks: [1100, 690, 1, 0],
        }),
      }),
      expect.objectContaining({
        id: 60,
        parent_faction_id: null,
        side: 3,
        category_id: null,
        description_zh: null,
        detail_json: expect.objectContaining({ spilloverRateIn: 0.5 }),
      }),
    ]);
    const factionSearch = result.searchIndex.filter((row) => row.entity_type === 'faction');
    expect(factionSearch.map((row) => [row.entity_id, row.cu_flags])).toEqual([
      [60, CU_FLAGS.EXCLUDE_FOR_LISTVIEW],
      [72, 0],
    ]);
  });

  it('当父阵营存在时应保留父阵营 ID', () => {
    const tables: DictDbcTables = {
      ...TABLES,
      factions: [
        TABLES.factions[0]!,
        {
          ...TABLES.factions[1]!,
          id: 469,
          parentFactionId: 0,
          nameZh: '联盟',
        },
      ],
    };
    const result = buildDictRecords(tables, [], {
      liveItems: new Map(),
      liveSpells: new Map(),
      liveSkillLines: [],
    });
    expect(result.factions[0]?.parent_faction_id).toBe(469);
  });

  it('当头衔无女性形式时应回退男性名且全部写检索行', () => {
    const result = build();
    expect(result.titles).toEqual([
      {
        id: 1,
        name_male_zh: '列兵 %s',
        name_female_zh: '列兵 %s',
        name_en: '',
        side: 3,
        source_json: { conditionId: 0, maskId: 0 },
      },
      {
        id: 2,
        name_male_zh: '囚犯',
        name_female_zh: '女囚',
        name_en: '',
        side: 3,
        source_json: { conditionId: 5, maskId: 15 },
      },
    ]);
    expect(result.searchIndex.filter((row) => row.entity_type === 'title')).toHaveLength(2);
  });

  it('当货币物品不在线上或分类未命中时应跳过 / 置空分类', () => {
    const result = build();
    expect(result.currencies).toEqual([
      expect.objectContaining({
        id: 1,
        item_id: 44990,
        category_id: 1,
        category_name_zh: '玩家',
        name_zh: '物品 44990',
        icon: 'inv_icon_44990',
        description_zh: '物品 44990 描述',
      }),
      expect.objectContaining({ id: 3, category_id: 2, category_name_zh: '元老' }),
    ]);
    expect(result.skipped).toMatchObject({ missingCurrencyItems: 1, currencyWithoutCategory: 0 });
    expect(result.searchIndex.filter((row) => row.entity_type === 'currency')).toHaveLength(2);
  });

  it('当事件挂节日 / 不挂节日时应分别取 zhCN 节日名与英文描述并把分钟换算成秒', () => {
    const result = build();
    expect(result.events).toEqual([
      expect.objectContaining({
        id: 1,
        holiday_id: 235,
        name_zh: '焰火节',
        name_en: 'Fireworks',
        description_zh: '庆祝焰火节',
        icon: 'holiday_fireworks',
        detail_json: {
          occurrenceSec: 300,
          lengthSec: 600,
          holidayStage: 0,
          worldEvent: 0,
          announce: 1,
        },
      }),
      expect.objectContaining({
        id: 7,
        holiday_id: 0,
        name_zh: 'Darkmoon Faire',
        name_en: 'Darkmoon Faire',
        description_zh: null,
        icon: '',
        detail_json: expect.objectContaining({ occurrenceSec: 0, lengthSec: 0 }),
      }),
    ]);
    expect(result.searchIndex.filter((row) => row.entity_type === 'event')).toHaveLength(2);
  });

  it('当线上专业行存在时应逐行写 skill 检索行并按类型 / ID 排序', () => {
    const result = build();
    const skills = result.searchIndex.filter((row) => row.entity_type === 'skill');
    expect(skills).toEqual([
      expect.objectContaining({
        entity_id: 197,
        name_zh: '裁缝',
        name_en: 'Tailoring',
        sub_text_zh: '专业',
        icon: 'trade_tailoring',
      }),
      expect.objectContaining({ entity_id: 753, name_zh: '种族骑术', sub_text_zh: '' }),
    ]);
    const keys = result.searchIndex.map((row) => `${row.entity_type}:${row.entity_id}`);
    expect(keys).toEqual(
      [...keys].sort((a, b) =>
        a.split(':')[0] === b.split(':')[0]
          ? Number(a.split(':')[1]) - Number(b.split(':')[1])
          : a.localeCompare(b),
      ),
    );
  });
});
