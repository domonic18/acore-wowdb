import { CU_FLAGS } from '@acore-wowdb/shared';
import { describe, expect, it } from 'vitest';

import type { LiveItemRef } from '../extractors/live.extractor.js';
import type {
  SkillLineAbilityRow,
  SkillLineRow,
  SpellDbcTables,
  SpellExtractionResult,
  SpellRow,
  SpellWorldData,
  TalentRow,
} from '../extractors/spell.extractor.js';
import { GOLDEN_SPELLS, makeSpell, makeTables } from '../../tests/helpers/spell-fixtures.js';
import { buildSpellRecords, type BuildSpellRecordsResult } from './spell.builder.js';

/** 棕色马驹（458）：MOD_MOUNTED 光环的 MiscValue 即坐骑生物 */
const MOUNT_SPELL = makeSpell({
  id: 458,
  nameZh: '棕色马驹',
  spellIconId: 101,
  effects: [{ effect: 6, aura: 78, miscValue: 4369 }],
});
/** 飞行坐骑：缰绳需 225 骑术，坐骑生物未上线 */
const FLYING_MOUNT_SPELL = makeSpell({
  id: 541,
  nameZh: '迅捷白色战马',
  spellIconId: 102,
  effects: [{ effect: 6, aura: 78, miscValue: 5000 }],
});
/** 天赋等级法术：客户端隐藏（HIDDEN_CLIENTSIDE），但必须豁免列表屏蔽 */
const TALENT_RANK_1 = makeSpell({
  id: 1000,
  attributes: 0x80,
  nameZh: '火力冲击',
  spellIconId: 103,
});
const TALENT_RANK_2 = makeSpell({
  id: 1001,
  attributes: 0x80,
  nameZh: '火力冲击',
  rankZh: '等级 2',
  spellIconId: 103,
});
/** 所属天赋树不存在的天赋（解析入库时应跳过） */
const ORPHAN_TALENT_SPELL = makeSpell({ id: 4003, nameZh: '孤儿天赋', spellIconId: 103 });
const HIDDEN_SPELL = makeSpell({
  id: 4000,
  attributes: 0x80,
  nameZh: '内部触发',
  spellIconId: 104,
});
const INTERNAL_NAME_SPELL = makeSpell({
  id: 4001,
  nameZh: '测试法术 (OLD)',
  spellIconId: 104,
});
const NO_NAME_SPELL = makeSpell({ id: 4002, spellIconId: 104 });
/** 带「学习法术」槽的物品上其余槽位的占位法术 */
const NOISE_SPELL = makeSpell({ id: 483, nameZh: '占位法术', spellIconId: 104 });
const RANGE_HIDDEN_SPELL = makeSpell({
  id: 4005,
  attributesEx3: 0x40000000,
  nameZh: '顺劈斩',
  rangeIndex: 35,
  spellIconId: 104,
});
const RECIPE_SPELL = makeSpell({
  id: 3000,
  attributes: 0x20,
  nameZh: '亚麻斗篷',
  spellIconId: 105,
  reagents: [
    { itemId: 2589, count: 2 },
    { itemId: 2589, count: 1 },
    { itemId: 999999, count: 1 },
  ],
  effects: [{ effect: 24, basePoints: 1, itemType: 2578 }],
});
const TEACH_SPELL = makeSpell({
  id: 5000,
  nameZh: '训练：火球术',
  spellIconId: 106,
  effects: [{ effect: 36, triggerSpell: 133 }],
});
const GLYPH_AURA_SPELL = makeSpell({
  id: 2000,
  nameZh: '雕文：奥术冲击',
  spellIconId: 107,
  descriptionZh: '提高奥术冲击的伤害。',
});
/** 雕文物品的「使用」法术：效果 74（Apply Glyph）的 MiscValue = GlyphProperties ID */
const GLYPH_APPLY_SPELL = makeSpell({
  id: 2001,
  nameZh: '使用雕文',
  spellIconId: 108,
  effects: [{ effect: 74, miscValue: 21 }],
});

const SPELLS: readonly SpellRow[] = [
  ...GOLDEN_SPELLS,
  MOUNT_SPELL,
  FLYING_MOUNT_SPELL,
  TALENT_RANK_1,
  TALENT_RANK_2,
  ORPHAN_TALENT_SPELL,
  HIDDEN_SPELL,
  INTERNAL_NAME_SPELL,
  NO_NAME_SPELL,
  NOISE_SPELL,
  RANGE_HIDDEN_SPELL,
  RECIPE_SPELL,
  TEACH_SPELL,
  GLYPH_AURA_SPELL,
  GLYPH_APPLY_SPELL,
];

const ICONS = new Map([
  [101, 'ability_mount_ridinghorse'],
  [102, 'ability_mount_whitetiger'],
  [103, 'spell_fire_flamebolt'],
  [104, 'inv_misc_questionmark'],
  [105, 'inv_misc_cape_01'],
  [106, 'spell_holy_magicalsentry'],
  [107, 'spell_arcane_arcanepotency'],
  [108, 'inv_misc_glyph'],
  [185, 'spell_fire_flamebolt'],
  [301, 'inv_misc_book_09'],
  [302, 'trade_tailoring'],
  [401, 'spell_fire_fire'],
  [501, 'spell_arcane_arcanepotency'],
]);

const SKILL_LINES: readonly SkillLineRow[] = [
  {
    id: 237,
    categoryId: 7,
    categoryNameZh: '职业',
    nameZh: '法师',
    descriptionZh: '',
    iconId: 301,
  },
  {
    id: 197,
    categoryId: 11,
    categoryNameZh: '专业',
    nameZh: '裁缝',
    descriptionZh: '裁缝专业',
    iconId: 302,
  },
  { id: 999, categoryId: -1, categoryNameZh: '', nameZh: '', descriptionZh: '', iconId: 0 },
];

const ABILITIES: readonly SkillLineAbilityRow[] = [
  {
    id: 1,
    skillLine: 237,
    spell: 133,
    classMask: 128,
    minSkillLineRank: 1,
    acquireMethod: 0,
    trivialHigh: 0,
    trivialLow: 0,
  },
  {
    id: 2,
    skillLine: 197,
    spell: 3000,
    classMask: 0,
    minSkillLineRank: 1,
    acquireMethod: 0,
    trivialHigh: 60,
    trivialLow: 35,
  },
];

const TALENTS: readonly TalentRow[] = [
  {
    id: 5,
    tabId: 41,
    tier: 1,
    column: 2,
    ranks: [1000, 1001],
    dependsOnTalentId: null,
    dependsOnRank: null,
  },
  {
    id: 6,
    tabId: 9999,
    tier: 0,
    column: 0,
    ranks: [4003],
    dependsOnTalentId: null,
    dependsOnRank: null,
  },
];

const TALENT_TABS: SpellDbcTables['talentTabs'] = new Map([
  [
    41,
    {
      nameZh: '火焰',
      classMask: 128,
      iconId: 401,
      orderIndex: 1,
      backgroundFile: 'Interface\\TalentFrame\\Fire',
    },
  ],
  [42, { nameZh: '', classMask: 1024, iconId: 0, orderIndex: 300, backgroundFile: '' }],
]);

const GLYPHS: SpellDbcTables['glyphs'] = new Map([
  [21, { spellId: 2000, typeFlags: 0, iconId: 501 }],
  [22, { spellId: 999999, typeFlags: 1, iconId: 501 }],
]);

function itemSpell(
  itemId: number,
  spellId: number,
  trigger: number,
  overrides: Partial<{
    requiredSkill: number;
    requiredSkillRank: number;
    allowableClass: number;
  }> = {},
) {
  return {
    itemId,
    itemClass: 15,
    itemSubclass: 5,
    spellId,
    trigger,
    requiredSkill: 0,
    requiredSkillRank: 0,
    allowableClass: -1,
    ...overrides,
  };
}

const WORLD: SpellWorldData = {
  trainers: [
    { id: 1, type: 0, requirement: 8, greetingZh: '你好，法师。' },
    { id: 2, type: 2, requirement: 0, greetingZh: '' },
  ],
  trainerSpells: [
    {
      trainerId: 1,
      spellId: 133,
      moneyCost: 120,
      reqSkillLine: 0,
      reqSkillRank: 0,
      reqAbilities: [116],
      reqLevel: 1,
    },
    {
      trainerId: 1,
      spellId: 999999,
      moneyCost: 0,
      reqSkillLine: 0,
      reqSkillRank: 0,
      reqAbilities: [],
      reqLevel: 1,
    },
    {
      trainerId: 2,
      spellId: 133,
      moneyCost: 999,
      reqSkillLine: 197,
      reqSkillRank: 1,
      reqAbilities: [],
      reqLevel: 5,
    },
  ],
  defaultTrainers: [
    { creatureId: 900, trainerId: 1 },
    { creatureId: 900, trainerId: 2 },
    { creatureId: 901, trainerId: 3 },
    { creatureId: 999999, trainerId: 1 },
  ],
  creatureSpells: [
    { creatureId: 900, spellId: 133 },
    { creatureId: 999999, spellId: 133 },
  ],
  itemSpells: [
    itemSpell(5656, 458, 6, { requiredSkill: 762, requiredSkillRank: 75 }),
    itemSpell(12345, 541, 6, { requiredSkill: 762, requiredSkillRank: 225 }),
    itemSpell(700, 3000, 6, { requiredSkill: 197, requiredSkillRank: 1 }),
    itemSpell(700, 483, 0),
    itemSpell(800, 133, 0),
    itemSpell(999999, 133, 0),
    itemSpell(40000, 2001, 0, { allowableClass: 128 }),
  ],
};

function liveItem(id: number, sourceMask = 0): LiveItemRef {
  return { id, nameZh: `物品 ${id}`, nameEn: `Item ${id}`, itemLevel: 1, sourceMask };
}

const LIVE_ITEMS = new Map<number, LiveItemRef>([
  [5656, liveItem(5656, 2)],
  [12345, liveItem(12345, 4)],
  [700, liveItem(700)],
  [800, liveItem(800)],
  [2578, liveItem(2578)],
  [2589, liveItem(2589)],
  [40000, liveItem(40000)],
]);

interface Overrides {
  readonly spells?: readonly SpellRow[];
  readonly world?: SpellWorldData;
  readonly liveItems?: ReadonlyMap<number, LiveItemRef>;
  readonly liveCreatureIds?: Iterable<number>;
}

function build(overrides: Overrides = {}): BuildSpellRecordsResult {
  const tables: SpellDbcTables = {
    ...makeTables(),
    spells: overrides.spells ?? SPELLS,
    icons: ICONS,
    skillLines: SKILL_LINES,
    skillLineAbilities: ABILITIES,
    glyphs: GLYPHS,
    talents: TALENTS,
    talentTabs: TALENT_TABS,
  };
  const extraction: SpellExtractionResult = {
    tables,
    dbcFingerprint: 'SP:test',
    sourceAnchor: 'anchor',
    totalSourceCount: tables.spells.length,
  };
  return buildSpellRecords(extraction, overrides.world ?? WORLD, {
    liveItems: overrides.liveItems ?? LIVE_ITEMS,
    liveCreatureIds: new Set(overrides.liveCreatureIds ?? [4369, 900, 12276]),
  });
}

function recordOf(result: BuildSpellRecordsResult, id: number) {
  const record = result.records.find((row) => row.id === id);
  if (!record) throw new Error(`spell ${id} 未构建`);
  return record;
}

function relationKeysOf(result: BuildSpellRecordsResult): string[] {
  return result.relations.map((row) => `${row.spell_id}:${row.relation_type}:${row.ref_id}`);
}

describe('buildSpellRecords · 分类与可见性', () => {
  it('当法术带 MOD_MOUNTED 光环时应优先归类为坐骑并写坐骑行与搜索行', () => {
    const result = build();
    const record = recordOf(result, 458);
    expect(record.category_type).toBe(8);
    expect(record.is_mount).toBe(true);
    expect(record.cu_flags).toBe(0);
    expect(result.mounts).toContainEqual({
      spell_id: 458,
      item_id: 5656,
      creature_id: 4369,
      name_zh: '棕色马驹',
      name_en: '',
      icon: 'ability_mount_ridinghorse',
      mount_type: 'ground',
      source_mask: 2,
      speed_ground: 60,
      speed_flying: 0,
      cu_flags: 0,
      detail_json: null,
    });
    expect(result.searchIndex).toContainEqual(
      expect.objectContaining({ entity_type: 'mount', entity_id: 458, popularity: 60 }),
    );
  });

  it('当缰绳需 225 骑术时应判为飞行 280%，坐骑生物未上线时 creature_id 为 null 并计数', () => {
    const result = build();
    const mount = result.mounts.find((row) => row.spell_id === 541);
    expect(mount).toMatchObject({
      item_id: 12345,
      creature_id: null,
      mount_type: 'flying',
      source_mask: 4,
      speed_ground: 0,
      speed_flying: 280,
    });
    expect(result.skipped.missingCreatureRefs).toBeGreaterThanOrEqual(1);
  });

  it('当无缰绳物品的坐骑时应屏蔽出列表（阵营 / 来源 / 骑术档位均无从判断）', () => {
    const result = build({ world: { ...WORLD, itemSpells: [] } });
    const mount = result.mounts.find((row) => row.spell_id === 458);
    expect(mount).toMatchObject({
      item_id: null,
      mount_type: 'ground',
      source_mask: 0,
      cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
    });
  });

  it('当天赋法术被客户端隐藏时仍应归类为天赋、豁免列表屏蔽并继承天赋树职业掩码', () => {
    const result = build();
    const record = recordOf(result, 1000);
    expect(record.category_type).toBe(2);
    expect(record.cu_flags).toBe(0);
    expect(record.class_mask).toBe(128);
    expect(record.detail_json).toMatchObject({
      talent: { tabId: 41, tier: 1, column: 2, maxRank: 2 },
    });
    expect(result.relations).toContainEqual({
      spell_id: 1000,
      relation_type: 'talent',
      ref_id: 5,
      extra_json: { rank: 1 },
    });
    expect(result.relations).toContainEqual({
      spell_id: 1001,
      relation_type: 'talent',
      ref_id: 5,
      extra_json: { rank: 2 },
    });
  });

  it('当法术既隐藏又无豁免身份时应标记 EXCLUDE_FOR_LISTVIEW 且搜索权重为 0', () => {
    const result = build();
    expect(recordOf(result, 4000).cu_flags).toBe(CU_FLAGS.EXCLUDE_FOR_LISTVIEW);
    expect(recordOf(result, 4001).cu_flags).toBe(CU_FLAGS.EXCLUDE_FOR_LISTVIEW);
    const hiddenRow = result.searchIndex.find((row) => row.entity_id === 4000);
    expect(hiddenRow).toMatchObject({ cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW, popularity: 0 });
  });

  it('当法术名为空时应回落为「法术 #id」', () => {
    expect(recordOf(build(), 4002).name_zh).toBe('法术 #4002');
  });

  it('当法术属 SkillLine 时应按分类映射 category_type 与 skill_line_id', () => {
    const record = recordOf(build(), 133);
    expect(record.category_type).toBe(1);
    expect(record.skill_line_id).toBe(237);
    expect(record.class_mask).toBe(128);
  });
});

describe('buildSpellRecords · 数值与效果', () => {
  it('当效果槽为空时应跳过，并按 80 级封顶折算数值、跳数、半径与产出 / 召唤实体', () => {
    const result = build();
    const fireball = recordOf(result, 133);
    const detail = fireball.detail_json as { effects: Record<string, number>[] };
    expect(detail.effects).toHaveLength(2);
    expect(detail.effects[0]).toMatchObject({
      index: 1,
      effect: 2,
      min: 16,
      max: 24,
      baseMin: 14,
      baseMax: 22,
      ticks: 0,
      itemId: 0,
      creatureId: 0,
    });
    expect(detail.effects[1]).toMatchObject({ index: 2, aura: 3, ticks: 2, auraPeriodMs: 2000 });

    const circle = recordOf(result, 34861).detail_json as { effects: Record<string, number>[] };
    expect(circle.effects[0]!.radiusYards).toBe(15);

    const egg = recordOf(result, 19453).detail_json as { effects: Record<string, number>[] };
    expect(egg.effects[0]).toMatchObject({ effect: 28, creatureId: 12276, itemId: 0 });

    const food = recordOf(result, 587).detail_json as { effects: Record<string, number>[] };
    expect(food.effects[0]).toMatchObject({ effect: 24, itemId: 5349, creatureId: 0 });

    const mount = recordOf(result, 458).detail_json as { effects: Record<string, number>[] };
    expect(mount.effects[0]).toMatchObject({ effect: 6, aura: 78, creatureId: 4369 });
  });

  it('当距离为自身或被标记不显示时应写 range_max 为 null', () => {
    const result = build();
    expect(recordOf(result, 133).range_max).toBe(35);
    expect(recordOf(result, 19453).range_max).toBeNull();
    const hidden = recordOf(result, 4005);
    expect(hidden.range_max).toBeNull();
    expect(hidden.detail_json).toMatchObject({ hidesRange: true });
  });

  it('当描述文本含变量时应解析为不含占位符的文本，空描述写 null', () => {
    const result = build();
    const fireball = recordOf(result, 133);
    expect(fireball.description_raw_zh).toContain('$s1');
    expect(fireball.description_parsed_zh).not.toContain('$');
    expect(fireball.aura_parsed_zh).not.toContain('$');
    expect(recordOf(result, 1000).description_parsed_zh).toBeNull();
    expect(recordOf(result, 1000).description_raw_zh).toBeNull();
  });
});

describe('buildSpellRecords · 关系', () => {
  it('当物品带「学习法术」槽时其余槽位不应产生触发关系', () => {
    const result = build();
    const keys = relationKeysOf(result);
    expect(keys).toContain('3000:item_teach:700');
    expect(keys).toContain('458:item_teach:5656');
    expect(keys).toContain('541:item_teach:12345');
    expect(keys).not.toContain('483:item_trigger:700');
    expect(keys).toContain('133:item_trigger:800');
    expect(result.relations.find((row) => row.ref_id === 800)).toMatchObject({
      relation_type: 'item_trigger',
      extra_json: { trigger: 0 },
    });
  });

  it('当效果触发 / 教会其他法术时应写 trigger 与 teach 关系', () => {
    const keys = relationKeysOf(build());
    expect(keys).toContain('10:trigger:42208');
    expect(keys).toContain('5000:teach:133');
    expect(keys).toContain('133:npc_cast:900');
  });

  it('当引用的实体不在线上时应丢弃关系并按类型计入 skipped', () => {
    const { skipped } = build();
    expect(skipped).toEqual({
      missingItemRefs: 2,
      missingCreatureRefs: 3,
      missingSpellRefs: 1,
      missingTrainerRefs: 1,
    });
  });

  it('当法术不在本轮集合内时应忽略其附属关系', () => {
    const result = build({ spells: [TEACH_SPELL] });
    expect(result.records).toHaveLength(1);
    expect(result.relations).toEqual([]);
    expect(result.skipped.missingSpellRefs).toBe(1);
  });
});

describe('buildSpellRecords · 训练师 / 配方 / 雕文 / 字典', () => {
  it('当训练师与生物均有效时应写训练师行并按 (生物, 法术) 去重', () => {
    const { trainers } = build();
    expect(trainers).toEqual([
      {
        creature_id: 900,
        trainer_type: 0,
        requirement: 8,
        spell_id: 133,
        spell_cost: 120,
        req_skill_id: 0,
        req_skill_value: 0,
        req_level: 1,
        req_abilities_json: [116],
        greeting_zh: '你好，法师。',
      },
    ]);
  });

  it('当配方产物与材料在线上时应写配方、反查表与 craft 来源', () => {
    const result = build();
    expect(result.recipes).toEqual([
      {
        spell_id: 3000,
        skill_line_id: 197,
        product_item_id: 2578,
        product_count: 2,
        req_skill_value: 1,
        orange_level: 1,
        yellow_level: 18,
        green_level: 35,
        gray_level: 60,
        reagents_json: [{ itemId: 2589, count: 3 }],
      },
    ]);
    expect(result.recipeReagents).toEqual([
      { reagent_item_id: 2589, recipe_spell_id: 3000, reagent_count: 3 },
    ]);
    expect(result.itemSourceRows).toEqual([
      {
        item_id: 2578,
        source_type: 'craft',
        ref_type: 'spell',
        ref_id: 3000,
        difficulty_tag: '',
        zone_id: null,
        drop_chance: null,
        extra_json: { refNameZh: '亚麻斗篷', refNameEn: '', refLevel: 1 },
      },
    ]);
  });

  it('当配方产物不在线上时应跳过配方并计入 missingItemRefs', () => {
    const liveItems = new Map(LIVE_ITEMS);
    liveItems.delete(2578);
    const result = build({ liveItems });
    expect(result.recipes).toEqual([]);
    expect(result.itemSourceRows).toEqual([]);
    expect(result.skipped.missingItemRefs).toBe(2);
  });

  it('当雕文物品以效果 74 指向 GlyphProperties 时应写雕文行，指向未构建法术的雕文跳过', () => {
    const { glyphs } = build();
    expect(glyphs).toEqual([
      {
        id: 21,
        spell_id: 2000,
        item_id: 40000,
        class_mask: 128,
        glyph_type: 0,
        name_zh: '雕文：奥术冲击',
        description_parsed_zh: '提高奥术冲击的伤害。',
        icon: 'spell_arcane_arcanepotency',
      },
    ]);
  });

  it('当 SkillLine 分类为负、天赋树名为空或序号越界时应回落 / 夹取', () => {
    const result = build();
    expect(result.skillLines).toContainEqual({
      id: 999,
      category_id: null,
      category_name_zh: '',
      category_name_en: '',
      name_zh: '技能 #999',
      name_en: '',
      description_zh: null,
      icon: '',
    });
    expect(result.skillLines.find((row) => row.id === 197)).toMatchObject({
      id: 197,
      category_id: 11,
      category_name_zh: '专业',
      category_name_en: '',
      name_zh: '裁缝',
    });
    expect(result.talentTabs).toContainEqual({
      id: 42,
      class_mask: 1024,
      tab_index: 255,
      name_zh: '天赋树 #42',
      name_en: '',
      icon: '',
      background_file: '',
    });
    expect(result.talents.map((row) => row.id)).toEqual([5]);
    // 天赋树不存在的天赋不入库，关系也不应悬空指向它
    expect(relationKeysOf(result)).not.toContain('4003:talent:6');
    expect(result.talents[0]).toMatchObject({
      tab_id: 41,
      row_index: 1,
      col_index: 2,
      rank_spell_ids_json: [1000, 1001],
    });
  });

  it('当输入顺序打乱时应输出确定性顺序', () => {
    const result = build();
    const shuffled = build({ spells: [...SPELLS].reverse() });
    expect(shuffled.records.map((row) => row.id)).toEqual(result.records.map((row) => row.id));
    expect(shuffled.relations).toEqual(result.relations);
    expect(shuffled.searchIndex).toEqual(result.searchIndex);
  });
});
