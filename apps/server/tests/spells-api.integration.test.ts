import type {
  CreaturesTable,
  ItemsTable,
  MountsTable,
  RecipeReagentsTable,
  RecipesTable,
  SpellsTable,
} from '@acore-wowdb/db';
import {
  CU_FLAGS,
  RACE_MASK_ALLIANCE,
  RACE_MASK_HORDE,
  spellDetailJsonSchema,
} from '@acore-wowdb/shared';
import type { Insertable } from 'kysely';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { z } from 'zod';

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { closeDb, getDb } from '../src/db/kysely.js';
import { closeRedis, getRedis } from '../src/db/redis.js';
import { resetCacheVersionForTest } from '../src/services/cache.service.js';
import { clearDynamicTooltipCacheForTest } from '../src/services/tooltip.service.js';

async function clearTestRedisKeys(): Promise<void> {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  const keys = await redis.keys(`${env.REDIS_KEY_PREFIX}*`);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}

function makeEffect(overrides: Record<string, number> = {}) {
  return {
    index: 1,
    effect: 2,
    aura: 0,
    mechanic: 0,
    min: 0,
    max: 0,
    baseMin: 0,
    baseMax: 0,
    perLevel: 0,
    ticks: 0,
    radiusYards: 0,
    auraPeriodMs: 0,
    amplitude: 0,
    chainTargets: 0,
    itemId: 0,
    creatureId: 0,
    miscValue: 0,
    miscValueB: 0,
    triggerSpellId: 0,
    pointsPerCombo: 0,
    bonusCoefficient: 0,
    ...overrides,
  };
}

/** 覆盖项按 Schema 输入态书写（带默认值的子字段可省略），parse 后补齐为完整输出态 */
function makeSpellDetail(overrides: Partial<z.input<typeof spellDetailJsonSchema>> = {}): string {
  return JSON.stringify(
    spellDetailJsonSchema.parse({
      powerType: 0,
      powerCost: 30,
      range: { minHostile: 0, maxHostile: 30, maxFriend: 30, flags: 0, nameZh: '中距离' },
      effects: [
        makeEffect({ index: 1, effect: 2, min: 20, max: 25, baseMin: 20, baseMax: 25 }),
        makeEffect({
          index: 2,
          effect: 6,
          aura: 3,
          itemId: 800,
          creatureId: 5001,
          triggerSpellId: 30,
        }),
      ],
      reagents: [
        { itemId: 2770, count: 2 },
        { itemId: 99999, count: 1 },
      ],
      ...overrides,
    }),
  );
}

function makeSpellRow(
  id: number,
  nameZh: string,
  overrides: Partial<Insertable<SpellsTable>> = {},
): Insertable<SpellsTable> {
  return {
    id,
    name_zh: nameZh,
    name_en: `Spell ${id}`,
    rank_zh: '',
    description_raw_zh: null,
    description_parsed_zh: null,
    aura_parsed_zh: null,
    icon: '',
    category_type: 1,
    school_mask: 16,
    mechanic: 0,
    dispel_type: 0,
    spell_level: 0,
    class_mask: 0,
    skill_line_id: 0,
    cast_time_ms: 0,
    cooldown_ms: 0,
    duration_ms: 0,
    range_max: null,
    is_mount: 0,
    cu_flags: 0,
    detail_json: '{}',
    ...overrides,
  };
}

function makeItemRow(
  id: number,
  nameZh: string,
  overrides: Partial<Insertable<ItemsTable>> = {},
): Insertable<ItemsTable> {
  return {
    id,
    name_zh: nameZh,
    name_en: `Item ${id}`,
    description_zh: null,
    description_en: null,
    icon: `inv_${id}`,
    display_id: 1,
    quality: 1,
    item_class: 7,
    item_subclass: 0,
    inventory_type: 0,
    item_level: 10,
    required_level: 0,
    bonding: 0,
    allowable_class_mask: 0xffffffff,
    allowable_race_mask: 0xffffffff,
    item_set_id: null,
    source_mask: 0,
    armor: 0,
    dps: null,
    delay: 0,
    stat_str: 0,
    stat_agi: 0,
    stat_sta: 0,
    stat_int: 0,
    stat_spi: 0,
    stat_sp: 0,
    stat_ap: 0,
    stat_crit: 0,
    stat_haste: 0,
    stat_hit: 0,
    stat_arp: 0,
    stat_resil: 0,
    cu_flags: 0,
    detail_json: null,
    ...overrides,
  };
}

function makeCreatureRow(
  id: number,
  nameZh: string,
  overrides: Partial<Insertable<CreaturesTable>> = {},
): Insertable<CreaturesTable> {
  return {
    id,
    name_zh: nameZh,
    name_en: `NPC ${id}`,
    sub_name_zh: '',
    sub_name_en: '',
    icon: '',
    display_id: 1000,
    min_level: 10,
    max_level: 10,
    rank_type: 0,
    creature_type: 1,
    family_id: 0,
    faction_id: 7,
    side: 0,
    npc_flags: 0,
    zone_id: null,
    base_creature_id: null,
    difficulty_ids_json: null,
    is_boss: 0,
    cu_flags: 0,
    detail_json: null,
    ...overrides,
  };
}

const RECIPES: Insertable<RecipesTable>[] = [
  {
    spell_id: 2366,
    skill_line_id: 186,
    product_item_id: 2841,
    product_count: 2,
    req_skill_value: 1,
    orange_level: 1,
    yellow_level: 25,
    green_level: 45,
    gray_level: 65,
    reagents_json: JSON.stringify([{ itemId: 2770, count: 2 }]),
  },
  {
    spell_id: 2368,
    skill_line_id: 186,
    product_item_id: 2841,
    product_count: 1,
    req_skill_value: 50,
    orange_level: 50,
    yellow_level: 70,
    green_level: 85,
    gray_level: 95,
    reagents_json: JSON.stringify([]),
  },
];

const RECIPE_REAGENTS: Insertable<RecipeReagentsTable>[] = [
  { reagent_item_id: 2770, recipe_spell_id: 2366, reagent_count: 2 },
  { reagent_item_id: 2770, recipe_spell_id: 2368, reagent_count: 3 },
];

describe('法术 / 坐骑 / 训练师 / 配方 REST + Tooltip 真实库与 Redis 集成测试', () => {
  const app = createApp({ publicDir: null });

  beforeAll(async () => {
    if (!env.WOWDB_MYSQL_DATABASE.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_MYSQL_DATABASE=${env.WOWDB_MYSQL_DATABASE}`,
      );
    }

    resetCacheVersionForTest();
    clearDynamicTooltipCacheForTest();
    await clearTestRedisKeys();

    const redis = getRedis();
    await redis.set(`${env.REDIS_KEY_PREFIX}version`, 'test-v1');

    const db = getDb();
    await db.deleteFrom('wowdb_spell_relations').execute();
    await db.deleteFrom('wowdb_trainers').execute();
    await db.deleteFrom('wowdb_recipes').execute();
    await db.deleteFrom('wowdb_recipe_reagents').execute();
    await db.deleteFrom('wowdb_mounts').execute();
    await db.deleteFrom('wowdb_spells').execute();
    await db.deleteFrom('wowdb_talents').execute();
    await db.deleteFrom('wowdb_talent_tabs').execute();
    await db.deleteFrom('wowdb_skill_lines').execute();
    // 本用例重建实体表，检索行与刷新点必须一并清空：否则会留下指向已删实体的悬空行，
    // 既污染全站搜索断言，也会被 sync 集成测试的质量守卫判为外键悬空
    await db.deleteFrom('wowdb_search_index').execute();
    await db.deleteFrom('wowdb_spawns').execute();
    await db.deleteFrom('wowdb_items').execute();
    await db.deleteFrom('wowdb_creatures').execute();

    await db
      .insertInto('wowdb_skill_lines')
      .values([
        {
          id: 186,
          category_id: 11,
          category_name_zh: '专业',
          category_name_en: 'Professions',
          name_zh: '炼金术',
          name_en: 'Alchemy',
          description_zh: null,
          icon: 'trade_alchemy',
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_talent_tabs')
      .values([
        {
          id: 2,
          class_mask: 128,
          tab_index: 1,
          name_zh: '冰霜',
          name_en: 'Frost',
          icon: 'spell_frost_frostbolt02',
          background_file: 'Talent-Frost-Mage.blp',
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_talents')
      .values([
        {
          id: 7,
          tab_id: 2,
          row_index: 3,
          col_index: 4,
          rank_spell_ids_json: JSON.stringify([116, 205]),
          depends_on_talent_id: null,
          depends_on_rank: null,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_items')
      .values([
        makeItemRow(2770, '铜矿石', { quality: 1 }),
        makeItemRow(2841, '青铜锭', { quality: 1 }),
        makeItemRow(800, '冰霜魔杖', { name_en: 'Frost Wand', quality: 2 }),
        makeItemRow(900, '寒冰箭秘典', { name_en: 'Tome of Frostbolt', quality: 4 }),
        makeItemRow(14242, '棕色驭风者缰绳', {
          name_en: 'Brown Wind Rider Reins',
          quality: 4,
          allowable_race_mask: RACE_MASK_ALLIANCE,
        }),
        makeItemRow(14243, '部落战马缰绳', {
          name_en: 'Horde Warhorse Reins',
          quality: 3,
          allowable_race_mask: RACE_MASK_HORDE,
        }),
      ])
      .execute();

    await db
      .insertInto('wowdb_creatures')
      .values([
        makeCreatureRow(5001, '训练师', {
          name_en: 'Trainer',
          sub_name_zh: '专业训练师',
          min_level: 10,
          max_level: 10,
        }),
        makeCreatureRow(5002, '职业训练师', {
          name_en: 'Class Trainer',
          sub_name_zh: '法师训练师',
          min_level: 60,
          max_level: 60,
        }),
        makeCreatureRow(1234, '棕色驭风者', {
          name_en: 'Brown Wind Rider',
          min_level: 60,
          max_level: 60,
        }),
        makeCreatureRow(1235, '部落战马', {
          name_en: 'Horde Warhorse',
          min_level: 60,
          max_level: 60,
        }),
      ])
      .execute();

    await db
      .insertInto('wowdb_spells')
      .values([
        makeSpellRow(116, '寒冰箭', {
          name_en: 'Frostbolt',
          rank_zh: '等级 1',
          description_raw_zh: '造成 $s1 点冰霜伤害。',
          description_parsed_zh: '造成 20 点冰霜伤害。',
          aura_parsed_zh: '',
          icon: 'spell_frost_frostbolt02',
          category_type: 1,
          school_mask: 16,
          spell_level: 4,
          class_mask: 128,
          skill_line_id: 3,
          cast_time_ms: 1500,
          range_max: 30,
          detail_json: makeSpellDetail(),
        }),
        makeSpellRow(205, '寒冰箭', {
          name_en: 'Frostbolt',
          rank_zh: '等级 2',
          icon: 'spell_frost_frostbolt02',
          category_type: 1,
          school_mask: 16,
          spell_level: 12,
          class_mask: 128,
          skill_line_id: 3,
          cast_time_ms: 1500,
          range_max: 30,
        }),
        makeSpellRow(30, '冰霜天赋', {
          name_en: 'Frost Talent',
          icon: 'icon_30',
          category_type: 1,
          school_mask: 16,
          spell_level: 10,
          class_mask: 128,
        }),
        makeSpellRow(31, '冰霜新星', {
          name_en: 'Frost Nova',
          icon: 'icon_31',
          category_type: 1,
          school_mask: 16,
          spell_level: 10,
          class_mask: 128,
        }),
        makeSpellRow(50, '学习寒冰箭', {
          name_en: 'Learn Frostbolt',
          category_type: 0,
          school_mask: 1,
          spell_level: 0,
          class_mask: 128,
        }),
        makeSpellRow(60, '冰霜冲击', {
          name_en: 'Frost Blast',
          icon: 'icon_60',
          aura_parsed_zh: '每 2 秒恢复 10 点法力值。',
          category_type: 4,
          school_mask: 16,
          mechanic: 2,
          dispel_type: 1,
          spell_level: 20,
          class_mask: 0,
          cooldown_ms: 60000,
          duration_ms: 15000,
        }),
        makeSpellRow(2366, '熔炼青铜', {
          name_en: 'Smelt Bronze',
          category_type: 3,
          school_mask: 1,
          spell_level: 5,
          skill_line_id: 186,
        }),
        makeSpellRow(2368, '锻造青铜', {
          name_en: 'Forge Bronze',
          category_type: 3,
          school_mask: 1,
          spell_level: 10,
          skill_line_id: 186,
        }),
        makeSpellRow(400, '隐藏法术', {
          name_en: 'Hidden Spell',
          category_type: 1,
          school_mask: 16,
          spell_level: 1,
          class_mask: 128,
          cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
        }),
      ])
      .execute();

    await db
      .insertInto('wowdb_spell_relations')
      .values([
        {
          spell_id: 116,
          relation_type: 'item_trigger',
          ref_id: 800,
          extra_json: JSON.stringify({ trigger: 1 }),
        },
        { spell_id: 116, relation_type: 'item_teach', ref_id: 900, extra_json: null },
        { spell_id: 116, relation_type: 'trigger', ref_id: 30, extra_json: null },
        { spell_id: 116, relation_type: 'teach', ref_id: 31, extra_json: null },
        { spell_id: 116, relation_type: 'npc_cast', ref_id: 5001, extra_json: null },
        {
          spell_id: 116,
          relation_type: 'talent',
          ref_id: 7,
          extra_json: JSON.stringify({ rank: 1 }),
        },
        { spell_id: 50, relation_type: 'teach', ref_id: 116, extra_json: null },
        { spell_id: 60, relation_type: 'trigger', ref_id: 116, extra_json: null },
        // 物品法术槽：800 施放 116 / 205 与一个派生库不存在的法术（spell=null），900 教会 116 / 205
        {
          spell_id: 205,
          relation_type: 'item_trigger',
          ref_id: 800,
          extra_json: JSON.stringify({ trigger: 0 }),
        },
        {
          spell_id: 999999,
          relation_type: 'item_trigger',
          ref_id: 800,
          extra_json: JSON.stringify({ trigger: 2 }),
        },
        { spell_id: 205, relation_type: 'item_teach', ref_id: 900, extra_json: null },
      ])
      .execute();

    await db
      .insertInto('wowdb_trainers')
      .values([
        {
          creature_id: 5001,
          trainer_type: 2,
          requirement: 0,
          spell_id: 116,
          spell_cost: 4500,
          req_skill_id: 0,
          req_skill_value: 0,
          req_level: 0,
          req_abilities_json: JSON.stringify([101, 102]),
          greeting_zh: '你好，冒险者。',
        },
        {
          creature_id: 5001,
          trainer_type: 2,
          requirement: 0,
          spell_id: 205,
          spell_cost: 4500,
          req_skill_id: 0,
          req_skill_value: 0,
          req_level: 0,
          req_abilities_json: null,
          greeting_zh: '你好，冒险者。',
        },
        {
          creature_id: 5002,
          trainer_type: 0,
          requirement: 8,
          spell_id: 116,
          spell_cost: 900,
          req_skill_id: 0,
          req_skill_value: 0,
          req_level: 0,
          req_abilities_json: JSON.stringify([]),
          greeting_zh: '你好，法师。',
        },
      ])
      .execute();

    await db.insertInto('wowdb_recipes').values(RECIPES).execute();
    await db.insertInto('wowdb_recipe_reagents').values(RECIPE_REAGENTS).execute();

    const mounts: Insertable<MountsTable>[] = [
      {
        spell_id: 33388,
        item_id: 14242,
        creature_id: 1234,
        name_zh: '棕色驭风者',
        name_en: 'Brown Wind Rider',
        icon: 'ability_mount_ridinghorse',
        mount_type: 'flying',
        source_mask: 1,
        speed_ground: 0,
        speed_flying: 280,
        cu_flags: 0,
        detail_json: null,
      },
      {
        spell_id: 33389,
        item_id: 14243,
        creature_id: 1235,
        name_zh: '部落战马',
        name_en: 'Horde Warhorse',
        icon: 'ability_mount_ridinghorse',
        mount_type: 'ground',
        source_mask: 2,
        speed_ground: 100,
        speed_flying: 0,
        cu_flags: 0,
        detail_json: null,
      },
      {
        spell_id: 33390,
        item_id: null,
        creature_id: null,
        name_zh: '双人火箭',
        name_en: 'Touring Rocket',
        icon: 'ability_mount_rocket2',
        mount_type: 'multi',
        source_mask: 4,
        speed_ground: 60,
        speed_flying: 150,
        cu_flags: 0,
        detail_json: null,
      },
      {
        spell_id: 33391,
        item_id: null,
        creature_id: null,
        name_zh: '隐藏坐骑',
        name_en: 'Hidden Mount',
        icon: '',
        mount_type: 'ground',
        source_mask: 0,
        speed_ground: 60,
        speed_flying: 0,
        cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
        detail_json: null,
      },
    ];
    await db.insertInto('wowdb_mounts').values(mounts).execute();

    await db
      .insertInto('wowdb_search_index')
      .values([
        {
          entity_type: 'spell',
          entity_id: 116,
          name_zh: '寒冰箭',
          name_en: 'Frostbolt',
          sub_text_zh: '法师',
          icon: 'spell_frost_frostbolt02',
          quality: -1,
          item_level: 4,
          req_level: 0,
          cu_flags: 0,
          popularity: 90,
        },
        {
          entity_type: 'mount',
          entity_id: 33388,
          name_zh: '棕色驭风者',
          name_en: 'Brown Wind Rider',
          sub_text_zh: '',
          icon: 'ability_mount_ridinghorse',
          quality: 4,
          item_level: 0,
          req_level: 0,
          cu_flags: 0,
          popularity: 80,
        },
      ])
      .execute();
  });

  afterAll(async () => {
    await clearTestRedisKeys();
    await closeRedis();
    await closeDb();
  });

  describe('GET /api/v1/spells', () => {
    it('当无筛选时应排除隐藏法术并按 ID 升序返回带最低训练费用的列表', async () => {
      const res = await request(app).get('/api/v1/spells');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(8);
      expect(res.body.items.map((s: { id: number }) => s.id)).toEqual([
        30, 31, 50, 60, 116, 205, 2366, 2368,
      ]);
      const frostbolt = res.body.items.find((s: { id: number }) => s.id === 116);
      expect(frostbolt).toEqual({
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
        trainingCost: 900,
        cuFlags: 0,
      });
      const secondRank = res.body.items.find((s: { id: number }) => s.id === 205);
      expect(secondRank.trainingCost).toBe(4500);
      const untrained = res.body.items.find((s: { id: number }) => s.id === 60);
      expect(untrained.trainingCost).toBeNull();
    });

    it('当按学派 / 职业 / 分类 / 机制 / 驱散 / 专业筛选时应只返回命中行', async () => {
      const frost = await request(app).get('/api/v1/spells').query({ school: 16 });
      expect(frost.body.items.map((s: { id: number }) => s.id)).toEqual([30, 31, 60, 116, 205]);

      const holy = await request(app).get('/api/v1/spells').query({ school: 1 });
      expect(holy.body.items.map((s: { id: number }) => s.id)).toEqual([50, 2366, 2368]);

      const mage = await request(app).get('/api/v1/spells').query({ class: 128 });
      expect(mage.body.items.map((s: { id: number }) => s.id)).toEqual([30, 31, 50, 116, 205]);

      const category = await request(app).get('/api/v1/spells').query({ category: 4 });
      expect(category.body.items.map((s: { id: number }) => s.id)).toEqual([60]);

      const mechanic = await request(app).get('/api/v1/spells').query({ mechanic: 2 });
      expect(mechanic.body.items.map((s: { id: number }) => s.id)).toEqual([60]);

      const dispel = await request(app).get('/api/v1/spells').query({ dispel: 1 });
      expect(dispel.body.items.map((s: { id: number }) => s.id)).toEqual([60]);

      const skill = await request(app).get('/api/v1/spells').query({ skillLineId: 3 });
      expect(skill.body.items.map((s: { id: number }) => s.id)).toEqual([116, 205]);
    });

    it('当按等级区间 / 关键词筛选时应只返回命中行', async () => {
      const range = await request(app).get('/api/v1/spells').query({ minLevel: 10, maxLevel: 12 });
      expect(range.body.items.map((s: { id: number }) => s.id)).toEqual([30, 31, 205, 2368]);

      const byNameZh = await request(app).get('/api/v1/spells').query({ q: '寒冰' });
      expect(byNameZh.body.items.map((s: { id: number }) => s.id)).toEqual([50, 116, 205]);

      const byNameEn = await request(app).get('/api/v1/spells').query({ q: 'Frost' });
      expect(byNameEn.body.items.map((s: { id: number }) => s.id)).toEqual([
        30, 31, 50, 60, 116, 205,
      ]);

      const byId = await request(app).get('/api/v1/spells').query({ q: '205' });
      expect(byId.body.items.map((s: { id: number }) => s.id)).toEqual([205]);
    });

    it('当按等级降序排序并分页时应先高后低且切页正确', async () => {
      const first = await request(app)
        .get('/api/v1/spells')
        .query({ sort: '-level', page: 1, pageSize: 3 });

      expect(first.status).toBe(200);
      expect(first.body.total).toBe(8);
      expect(first.body.items.map((s: { id: number }) => s.id)).toEqual([60, 205, 30]);

      const second = await request(app)
        .get('/api/v1/spells')
        .query({ sort: '-level', page: 2, pageSize: 3 });
      expect(second.body.items.map((s: { id: number }) => s.id)).toEqual([31, 2368, 2366]);
    });

    it('当筛选参数非法或矛盾时应返回 400', async () => {
      const badSort = await request(app).get('/api/v1/spells').query({ sort: 'foo' });
      expect(badSort.status).toBe(400);
      expect(badSort.body.error.code).toBe('BAD_REQUEST');

      const tooHigh = await request(app).get('/api/v1/spells').query({ minLevel: 90 });
      expect(tooHigh.status).toBe(400);

      const reversed = await request(app)
        .get('/api/v1/spells')
        .query({ minLevel: 60, maxLevel: 10 });
      expect(reversed.status).toBe(400);
      expect(reversed.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('GET /api/v1/spells/:id 与 /spells/:id/related', () => {
    it('当按 ID 直达查询时应返回摘要、文本、联表补齐的效果与材料', async () => {
      const res = await request(app).get('/api/v1/spells/116');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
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
        trainingCost: 900,
        cuFlags: 0,
        descriptionRawZh: '造成 $s1 点冰霜伤害。',
        descriptionParsedZh: '造成 20 点冰霜伤害。',
        auraParsedZh: '',
      });

      expect(res.body.detail.powerCost).toBe(30);
      expect(res.body.detail.range).toEqual({
        minHostile: 0,
        maxHostile: 30,
        maxFriend: 30,
        flags: 0,
        nameZh: '中距离',
      });
      expect(res.body.detail.effects).toHaveLength(2);
      expect(res.body.detail.reagents).toEqual([
        { itemId: 2770, count: 2 },
        { itemId: 99999, count: 1 },
      ]);

      expect(res.body.effects).toHaveLength(2);
      expect(res.body.effects[0]).toMatchObject({
        index: 1,
        effect: 2,
        min: 20,
        max: 25,
        baseMin: 20,
        baseMax: 25,
        item: null,
        creature: null,
        triggerSpell: null,
      });
      expect(res.body.effects[1]).toMatchObject({
        index: 2,
        effect: 6,
        aura: 3,
        item: {
          id: 800,
          nameZh: '冰霜魔杖',
          nameEn: 'Frost Wand',
          icon: 'inv_800',
          quality: 2,
        },
        creature: { id: 5001, nameZh: '训练师', nameEn: 'Trainer' },
        triggerSpell: {
          id: 30,
          nameZh: '冰霜天赋',
          nameEn: 'Frost Talent',
          rankZh: '',
          icon: 'icon_30',
          categoryType: 1,
          schoolMask: 16,
          spellLevel: 10,
        },
      });

      expect(res.body.reagents).toEqual([
        {
          itemId: 2770,
          count: 2,
          nameZh: '铜矿石',
          nameEn: 'Item 2770',
          icon: 'inv_2770',
          quality: 1,
        },
        { itemId: 99999, count: 1, nameZh: '', nameEn: '', icon: '', quality: -1 },
      ]);
    });

    it('当隐藏法术直达时应仍返回 200 且无描述文本回落为空串', async () => {
      const res = await request(app).get('/api/v1/spells/400');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: 400,
        cuFlags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
        descriptionRawZh: '',
        descriptionParsedZh: '',
        auraParsedZh: '',
      });
    });

    it('当查询关联时应返回物品 / 法术 / NPC / 训练师 / 天赋各分组的去重结果', async () => {
      const res = await request(app).get('/api/v1/spells/116/related');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        triggeredByItems: [
          {
            id: 800,
            nameZh: '冰霜魔杖',
            nameEn: 'Frost Wand',
            icon: 'inv_800',
            quality: 2,
            trigger: 1,
          },
        ],
        taughtByItems: [
          {
            id: 900,
            nameZh: '寒冰箭秘典',
            nameEn: 'Tome of Frostbolt',
            icon: 'inv_900',
            quality: 4,
            trigger: 6,
          },
        ],
        taughtBySpells: [
          {
            id: 50,
            nameZh: '学习寒冰箭',
            nameEn: 'Learn Frostbolt',
            rankZh: '',
            icon: '',
            categoryType: 0,
            schoolMask: 1,
            spellLevel: 0,
          },
        ],
        teaches: [
          {
            id: 31,
            nameZh: '冰霜新星',
            nameEn: 'Frost Nova',
            rankZh: '',
            icon: 'icon_31',
            categoryType: 1,
            schoolMask: 16,
            spellLevel: 10,
          },
        ],
        triggers: [
          {
            id: 30,
            nameZh: '冰霜天赋',
            nameEn: 'Frost Talent',
            rankZh: '',
            icon: 'icon_30',
            categoryType: 1,
            schoolMask: 16,
            spellLevel: 10,
          },
        ],
        triggeredBy: [
          {
            id: 60,
            nameZh: '冰霜冲击',
            nameEn: 'Frost Blast',
            rankZh: '',
            icon: 'icon_60',
            categoryType: 4,
            schoolMask: 16,
            spellLevel: 20,
          },
        ],
        castByNpcs: [
          {
            id: 5001,
            nameZh: '训练师',
            nameEn: 'Trainer',
            subNameZh: '专业训练师',
            minLevel: 10,
            maxLevel: 10,
            rankType: 0,
          },
        ],
        taughtByTrainers: [
          {
            id: 5002,
            nameZh: '职业训练师',
            nameEn: 'Class Trainer',
            subNameZh: '法师训练师',
            minLevel: 60,
            maxLevel: 60,
            rankType: 0,
            trainerType: 0,
            cost: 900,
            reqSkillId: 0,
            reqSkillValue: 0,
            reqLevel: 0,
            reqAbilities: [],
          },
          {
            id: 5001,
            nameZh: '训练师',
            nameEn: 'Trainer',
            subNameZh: '专业训练师',
            minLevel: 10,
            maxLevel: 10,
            rankType: 0,
            trainerType: 2,
            cost: 4500,
            reqSkillId: 0,
            reqSkillValue: 0,
            reqLevel: 0,
            reqAbilities: [101, 102],
          },
        ],
        talent: {
          talentId: 7,
          nameZh: '寒冰箭',
          nameEn: 'Frostbolt',
          tabId: 2,
          tabNameZh: '冰霜',
          tabNameEn: 'Frost',
          tier: 3,
          column: 4,
          maxRank: 2,
        },
      });

      // 非天赋 / 非训练师法术：关联各空列表与 talent=null
      const plain = await request(app).get('/api/v1/spells/31/related');
      expect(plain.status).toBe(200);
      expect(plain.body).toMatchObject({
        teaches: [],
        triggers: [],
        triggeredBy: [],
        castByNpcs: [],
        taughtByTrainers: [],
        talent: null,
      });
      // 31 被 116 教学（teach ref_id=31）
      expect(plain.body.taughtBySpells).toEqual([
        {
          id: 116,
          nameZh: '寒冰箭',
          nameEn: 'Frostbolt',
          rankZh: '等级 1',
          icon: 'spell_frost_frostbolt02',
          categoryType: 1,
          schoolMask: 16,
          spellLevel: 4,
        },
      ]);
    });

    it('当法术不存在或 ID 非法时应分别返回 404 与 400', async () => {
      const missing = await request(app).get('/api/v1/spells/9999999');
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('NOT_FOUND');

      const missingRelated = await request(app).get('/api/v1/spells/9999999/related');
      expect(missingRelated.status).toBe(404);

      const zero = await request(app).get('/api/v1/spells/0');
      expect(zero.status).toBe(400);
      expect(zero.body.error.code).toBe('BAD_REQUEST');

      const invalid = await request(app).get('/api/v1/spells/abc');
      expect(invalid.status).toBe(400);
      expect(invalid.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('GET /api/v1/mounts', () => {
    it('当无筛选时应排除隐藏坐骑并按 ID 升序返回带物品 / 生物联表信息的列表', async () => {
      const res = await request(app).get('/api/v1/mounts');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(3);
      expect(res.body.items.map((m: { spellId: number }) => m.spellId)).toEqual([
        33388, 33389, 33390,
      ]);
      expect(res.body.items[0]).toEqual({
        spellId: 33388,
        nameZh: '棕色驭风者',
        nameEn: 'Brown Wind Rider',
        icon: 'ability_mount_ridinghorse',
        mountType: 'flying',
        speedGround: 0,
        speedFlying: 280,
        sourceMask: 1,
        side: 'alliance',
        itemId: 14242,
        itemNameZh: '棕色驭风者缰绳',
        itemNameEn: 'Brown Wind Rider Reins',
        itemQuality: 4,
        creatureId: 1234,
        creatureNameZh: '棕色驭风者',
        cuFlags: 0,
      });
      // 无缰绳物品的坐骑：side 回落 both，物品字段取默认值
      expect(res.body.items[2]).toMatchObject({
        spellId: 33390,
        side: 'both',
        itemId: null,
        itemNameZh: '',
        itemNameEn: '',
        itemQuality: -1,
        creatureId: null,
        creatureNameZh: '',
      });
    });

    it('当按类型 / 阵营 / 关键词筛选时应只返回命中行', async () => {
      const flying = await request(app).get('/api/v1/mounts').query({ mountType: 'flying' });
      expect(flying.body.items.map((m: { spellId: number }) => m.spellId)).toEqual([33388]);

      const alliance = await request(app).get('/api/v1/mounts').query({ side: 'alliance' });
      expect(alliance.body.items.map((m: { spellId: number }) => m.spellId)).toEqual([33388]);

      const horde = await request(app).get('/api/v1/mounts').query({ side: 'horde' });
      expect(horde.body.items.map((m: { spellId: number }) => m.spellId)).toEqual([33389]);

      const both = await request(app).get('/api/v1/mounts').query({ side: 'both' });
      expect(both.body.items.map((m: { spellId: number }) => m.spellId)).toEqual([33390]);

      const byName = await request(app).get('/api/v1/mounts').query({ q: '驭风者' });
      expect(byName.body.items.map((m: { spellId: number }) => m.spellId)).toEqual([33388]);

      const byId = await request(app).get('/api/v1/mounts').query({ q: '33389' });
      expect(byId.body.items.map((m: { spellId: number }) => m.spellId)).toEqual([33389]);
    });

    it('当按速度降序排序并分页时应按双方速度较大值排序且切页正确', async () => {
      const sorted = await request(app)
        .get('/api/v1/mounts')
        .query({ sort: '-speed', page: 1, pageSize: 2 });

      expect(sorted.status).toBe(200);
      expect(sorted.body.items.map((m: { spellId: number }) => m.spellId)).toEqual([33388, 33390]);

      const second = await request(app)
        .get('/api/v1/mounts')
        .query({ sort: '-speed', page: 2, pageSize: 2 });
      expect(second.body.items.map((m: { spellId: number }) => m.spellId)).toEqual([33389]);
    });

    it('当筛选参数非法时应返回 400', async () => {
      const badType = await request(app).get('/api/v1/mounts').query({ mountType: 'rocket' });
      expect(badType.status).toBe(400);
      expect(badType.body.error.code).toBe('BAD_REQUEST');

      const badSide = await request(app).get('/api/v1/mounts').query({ side: 'neutral' });
      expect(badSide.status).toBe(400);
    });
  });

  describe('GET /npcs/:id/trains', () => {
    it('当查询专业训练师时应取首行 trainerType / greeting 并按法术等级升序返回货架', async () => {
      const res = await request(app).get('/api/v1/npcs/5001/trains');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        trainerType: 2,
        requirement: 0,
        greetingZh: '你好，冒险者。',
        spells: [
          {
            id: 116,
            nameZh: '寒冰箭',
            nameEn: 'Frostbolt',
            rankZh: '等级 1',
            icon: 'spell_frost_frostbolt02',
            categoryType: 1,
            schoolMask: 16,
            spellLevel: 4,
            skillLineId: 3,
            cost: 4500,
            reqSkillId: 0,
            reqSkillValue: 0,
            reqLevel: 0,
            reqAbilities: [101, 102],
          },
          {
            id: 205,
            nameZh: '寒冰箭',
            nameEn: 'Frostbolt',
            rankZh: '等级 2',
            icon: 'spell_frost_frostbolt02',
            categoryType: 1,
            schoolMask: 16,
            spellLevel: 12,
            skillLineId: 3,
            cost: 4500,
            reqSkillId: 0,
            reqSkillValue: 0,
            reqLevel: 0,
            reqAbilities: [],
          },
        ],
      });
    });

    it('当查询职业训练师时应返回 requirement 为职业 ID 且只有单条法术', async () => {
      const res = await request(app).get('/api/v1/npcs/5002/trains');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        trainerType: 0,
        requirement: 8,
        greetingZh: '你好，法师。',
      });
      expect(res.body.spells).toHaveLength(1);
      expect(res.body.spells[0]).toMatchObject({ id: 116, cost: 900, reqAbilities: [] });
    });

    it('当 NPC 不是训练师时应返回 trainerType=null 与空法术列表', async () => {
      const res = await request(app).get('/api/v1/npcs/1234/trains');

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        trainerType: null,
        requirement: 0,
        greetingZh: '',
        spells: [],
      });
    });

    it('当 NPC 不存在或 ID 非法时应分别返回 404 与 400', async () => {
      const missing = await request(app).get('/api/v1/npcs/9999999/trains');
      expect(missing.status).toBe(404);

      const invalid = await request(app).get('/api/v1/npcs/abc/trains');
      expect(invalid.status).toBe(400);
    });
  });

  describe('GET /items/:id/recipes 与 /items/:id/spells', () => {
    it('当查询可制作物品的配方时应按技能要求升序返回带材料与专业名的配方', async () => {
      const res = await request(app).get('/api/v1/items/2841/recipes');

      expect(res.status).toBe(200);
      expect(res.body.reagentFor).toEqual([]);
      expect(res.body.craftedBy).toHaveLength(2);
      expect(res.body.craftedBy[0]).toEqual({
        id: 2366,
        nameZh: '熔炼青铜',
        nameEn: 'Smelt Bronze',
        rankZh: '',
        icon: '',
        categoryType: 3,
        schoolMask: 1,
        spellLevel: 5,
        skillLineId: 186,
        skillLineNameZh: '炼金术',
        skillLineNameEn: 'Alchemy',
        reqSkillValue: 1,
        productItemId: 2841,
        productCount: 2,
        orangeLevel: 1,
        yellowLevel: 25,
        greenLevel: 45,
        grayLevel: 65,
        reagents: [
          {
            itemId: 2770,
            nameZh: '铜矿石',
            nameEn: 'Item 2770',
            icon: 'inv_2770',
            quality: 1,
            count: 2,
          },
        ],
      });
      expect(res.body.craftedBy[1]).toMatchObject({
        id: 2368,
        reqSkillValue: 50,
        productCount: 1,
        reagents: [{ itemId: 2770, count: 3 }],
      });
    });

    it('当查询作为材料的配方时应返回不带 reagents 字段的引用列表', async () => {
      const res = await request(app).get('/api/v1/items/2770/recipes');

      expect(res.status).toBe(200);
      expect(res.body.craftedBy).toEqual([]);
      expect(res.body.reagentFor.map((r: { id: number }) => r.id)).toEqual([2366, 2368]);
      expect(res.body.reagentFor[0]).toMatchObject({
        id: 2366,
        skillLineNameZh: '炼金术',
        productItemId: 2841,
      });
      expect('reagents' in res.body.reagentFor[0]).toBe(false);
    });

    it('当查询物品法术槽时应分别返回施放列表（含缺失法术 null）与教会列表', async () => {
      const casts = await request(app).get('/api/v1/items/800/spells');
      expect(casts.status).toBe(200);
      expect(casts.body.teaches).toEqual([]);
      expect(casts.body.casts).toEqual([
        { trigger: 2, spell: null },
        {
          trigger: 1,
          spell: {
            id: 116,
            nameZh: '寒冰箭',
            nameEn: 'Frostbolt',
            rankZh: '等级 1',
            icon: 'spell_frost_frostbolt02',
            categoryType: 1,
            schoolMask: 16,
            spellLevel: 4,
          },
        },
        {
          trigger: 0,
          spell: {
            id: 205,
            nameZh: '寒冰箭',
            nameEn: 'Frostbolt',
            rankZh: '等级 2',
            icon: 'spell_frost_frostbolt02',
            categoryType: 1,
            schoolMask: 16,
            spellLevel: 12,
          },
        },
      ]);

      const teaches = await request(app).get('/api/v1/items/900/spells');
      expect(teaches.status).toBe(200);
      expect(teaches.body.casts).toEqual([]);
      expect(teaches.body.teaches.map((s: { id: number }) => s.id)).toEqual([116, 205]);

      const none = await request(app).get('/api/v1/items/2770/spells');
      expect(none.body).toEqual({ casts: [], teaches: [] });
    });

    it('当物品不存在或 ID 非法时应分别返回 404 与 400', async () => {
      const missingRecipes = await request(app).get('/api/v1/items/9999999/recipes');
      expect(missingRecipes.status).toBe(404);

      const missingSpells = await request(app).get('/api/v1/items/9999999/spells');
      expect(missingSpells.status).toBe(404);

      const invalid = await request(app).get('/api/v1/items/abc/recipes');
      expect(invalid.status).toBe(400);
    });
  });

  describe('Tooltip 与搜索的 spell / mount 接入', () => {
    it('当请求法术 Tooltip 时应返回施法 / 消耗 / 距离 / 描述行并写入版本化 Redis 缓存', async () => {
      const res = await request(app).get('/api/v1/tooltip/spell/116');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        key: 'spell:116',
        entityType: 'spell',
        quality: -1,
        nameZh: '寒冰箭',
        nameEn: 'Frostbolt',
        icon: 'spell_frost_frostbolt02',
        url: `${env.PUBLIC_BASE_URL}/spell/116`,
      });
      expect(res.body.lines).toEqual([
        { text: '等级 1', color: '#ffd100' },
        { text: '1.5 秒施法时间', color: '#ffffff' },
        { text: '30法力值', color: '#ffffff' },
        { text: '30 码 (中距离)', color: '#ffffff' },
        { text: '造成 20 点冰霜伤害。', color: '#ffffff' },
      ]);

      const redis = getRedis();
      const cached = await redis.get(`${env.REDIS_KEY_PREFIX}tooltip:spell:116:test-v1`);
      expect(cached).not.toBeNull();
    });

    it('当请求不存在法术的 Tooltip 时应返回 404', async () => {
      const res = await request(app).get('/api/v1/tooltip/spell/9999999');

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('当批量查询含 spell key 时应返回 quality=-1 的摘要且跳过不存在的 key', async () => {
      const res = await request(app)
        .get('/api/v1/tooltip/batch')
        .query({ keys: 'spell:116,spell:9999999,item:2770' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { key: 'spell:116', nameZh: '寒冰箭', quality: -1, icon: 'spell_frost_frostbolt02' },
        { key: 'item:2770', nameZh: '铜矿石', quality: 1, icon: 'inv_2770' },
      ]);
    });

    it('当按法术 / 坐骑类型搜索时应命中 search_index 对应行', async () => {
      const spell = await request(app).get('/api/v1/search').query({ q: '寒冰', type: 'spell' });
      expect(spell.status).toBe(200);
      expect(spell.body.total).toBe(1);
      expect(spell.body.items[0]).toMatchObject({ entityType: 'spell', entityId: 116 });

      const mount = await request(app).get('/api/v1/search').query({ q: '驭风者', type: 'mount' });
      expect(mount.status).toBe(200);
      expect(mount.body.total).toBe(1);
      expect(mount.body.items[0]).toMatchObject({ entityType: 'mount', entityId: 33388 });
    });
  });
});
