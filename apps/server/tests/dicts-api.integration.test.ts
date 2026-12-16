import type { ItemsTable } from '@acore-wowdb/db';
import type { Insertable } from 'kysely';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { closeDb, getDb } from '../src/db/kysely.js';
import { closeRedis, getRedis } from '../src/db/redis.js';
import { resetCacheVersionForTest } from '../src/services/cache.service.js';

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
    quality: 4,
    item_class: 4,
    item_subclass: 1,
    inventory_type: 1,
    item_level: 80,
    required_level: 80,
    bonding: 1,
    allowable_class_mask: 0xffffffff,
    allowable_race_mask: 0xffffffff,
    item_set_id: null,
    source_mask: 0,
    armor: 100,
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

const SET_PIECES = {
  requiredSkillId: 0,
  requiredSkillRank: 0,
  pieces: [
    {
      itemId: 8001,
      nameZh: '圣光头盔',
      nameEn: 'Helm of Light',
      icon: 'inv_helmet_01',
      quality: 4,
      itemLevel: 80,
      reqLevel: 80,
      inventoryType: 1,
    },
    {
      itemId: 8002,
      nameZh: '圣光护腿',
      nameEn: 'Legplates of Light',
      icon: 'inv_pants_01',
      quality: 4,
      itemLevel: 80,
      reqLevel: 80,
      inventoryType: 7,
    },
  ],
};

const SET_BONUSES = [
  {
    threshold: 2,
    spellId: 1000,
    spellNameZh: '圣光加成',
    spellNameEn: 'Light Bonus',
    spellIcon: 'spell_holy_blessingofstrength',
    spellDescriptionZh: '装备 2 件：法术强度提高 20 点。',
  },
];

function searchRow(entityType: 'faction', entityId: number, nameZh: string, cuFlags: number) {
  return {
    entity_type: entityType,
    entity_id: entityId,
    name_zh: nameZh,
    name_en: `${nameZh} EN`,
    sub_text_zh: '',
    icon: '',
    quality: -1,
    item_level: 0,
    req_level: 0,
    cu_flags: cuFlags,
    popularity: 0,
  };
}

describe('字典域（套装 / 成就 / 阵营 / 专业 / 事件 / 头衔 / 货币）REST 真实库与 Redis 集成测试', () => {
  const app = createApp({ publicDir: null });

  beforeAll(async () => {
    if (!env.WOWDB_MYSQL_DATABASE.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_MYSQL_DATABASE=${env.WOWDB_MYSQL_DATABASE}`,
      );
    }

    resetCacheVersionForTest();
    const redis = getRedis();
    if (redis.status === 'wait') {
      await redis.connect();
    }
    const keys = await redis.keys(`${env.REDIS_KEY_PREFIX}*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
    await redis.set(`${env.REDIS_KEY_PREFIX}version`, 'dicts-test-v1');

    const db = getDb();
    await db.deleteFrom('wowdb_item_sets').execute();
    await db.deleteFrom('wowdb_achievement_criteria').execute();
    await db.deleteFrom('wowdb_achievements').execute();
    await db.deleteFrom('wowdb_achievement_categories').execute();
    await db.deleteFrom('wowdb_factions').execute();
    await db.deleteFrom('wowdb_skill_lines').execute();
    await db.deleteFrom('wowdb_events').execute();
    await db.deleteFrom('wowdb_titles').execute();
    await db.deleteFrom('wowdb_currencies').execute();
    // 本用例重建物品与阵营实体表，检索行与刷新点必须一并清空，避免留下悬空行
    await db.deleteFrom('wowdb_search_index').execute();
    await db.deleteFrom('wowdb_spawns').execute();
    await db.deleteFrom('wowdb_items').execute();

    await db
      .insertInto('wowdb_items')
      .values([
        makeItemRow(8001, '圣光头盔', { item_set_id: 1, inventory_type: 1 }),
        makeItemRow(8002, '圣光护腿', { inventory_type: 7 }),
        makeItemRow(8003, '散件腰带', { inventory_type: 6 }),
      ])
      .execute();

    await db
      .insertInto('wowdb_item_sets')
      .values([
        {
          id: 1,
          name_zh: '圣光套装',
          name_en: 'Light Set',
          class_mask: 2 | 16,
          set_type: 'tier',
          min_item_level: 80,
          max_item_level: 80,
          piece_count: 2,
          items_json: JSON.stringify(SET_PIECES),
          bonuses_json: JSON.stringify(SET_BONUSES),
        },
        {
          id: 2,
          name_zh: '角斗士套装',
          name_en: 'Gladiator Set',
          class_mask: 1,
          set_type: 'pvp',
          min_item_level: 200,
          max_item_level: 220,
          piece_count: 0,
          items_json: JSON.stringify({ requiredSkillId: 0, requiredSkillRank: 0, pieces: [] }),
          bonuses_json: JSON.stringify([]),
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_achievement_categories')
      .values([
        { id: 81, parent_id: null, name_zh: '综合', name_en: 'General', ui_order: 0 },
        { id: 149, parent_id: 81, name_zh: '任务', name_en: 'Quests', ui_order: 1 },
        { id: 150, parent_id: 81, name_zh: '探索', name_en: 'Exploration', ui_order: 2 },
      ])
      .execute();

    const detailJson = JSON.stringify({
      instanceId: 0,
      uiOrder: 0,
      minimumCriteria: 0,
      sharesCriteria: 0,
    });
    await db
      .insertInto('wowdb_achievements')
      .values([
        {
          id: 6,
          name_zh: '升级',
          name_en: 'Level Up',
          description_zh: '达到 10 级。',
          category_id: 149,
          parent_category_id: 81,
          points: 10,
          side: 3,
          icon: 'Achievement_Level_10',
          reward_zh: '',
          prev_achievement_id: null,
          achievement_flags: 0,
          cu_flags: 0,
          detail_json: detailJson,
        },
        {
          id: 7,
          name_zh: '探索东部王国',
          name_en: 'Explore Eastern Kingdoms',
          description_zh: '探索东部王国的各个区域。',
          category_id: 150,
          parent_category_id: 81,
          points: 25,
          side: 3,
          icon: 'Achievement_Zone_EasternKinglands_01',
          reward_zh: '头衔：探索者',
          prev_achievement_id: 6,
          achievement_flags: 1,
          cu_flags: 0,
          detail_json: JSON.stringify({
            instanceId: 0,
            uiOrder: 2,
            minimumCriteria: 0,
            sharesCriteria: 0,
          }),
        },
        {
          id: 8,
          name_zh: '统计页计数器',
          name_en: 'Statistic Counter',
          description_zh: null,
          category_id: 149,
          parent_category_id: 81,
          points: 0,
          side: 3,
          icon: 'Spell_Holy_BlessingOfStrength',
          reward_zh: '',
          prev_achievement_id: null,
          achievement_flags: 1,
          cu_flags: 1,
          detail_json: detailJson,
        },
        {
          id: 9,
          name_zh: '联盟的荣耀',
          name_en: 'Glory of the Alliance',
          description_zh: null,
          category_id: 81,
          parent_category_id: null,
          points: 50,
          side: 1,
          icon: 'Achievement_Alliance_01',
          reward_zh: '',
          prev_achievement_id: null,
          achievement_flags: 0,
          cu_flags: 0,
          detail_json: detailJson,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_achievement_criteria')
      .values([
        {
          id: 1,
          achievement_id: 7,
          criteria_type: 1,
          asset_id: 1519,
          quantity: 1,
          description_zh: '探索暴风城',
          order_index: 1,
        },
        {
          id: 2,
          achievement_id: 7,
          criteria_type: 1,
          asset_id: 12,
          quantity: 1,
          description_zh: '探索艾尔文森林',
          order_index: 0,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_factions')
      .values([
        {
          id: 469,
          parent_faction_id: null,
          name_zh: '联盟',
          name_en: 'Alliance',
          description_zh: null,
          side: 1,
          category_id: null,
          detail_json: JSON.stringify({ reputationListId: -1 }),
        },
        {
          id: 72,
          parent_faction_id: 469,
          name_zh: '暴风城',
          name_en: 'Stormwind City',
          description_zh: '人类王国的首都。',
          side: 1,
          category_id: 19,
          detail_json: JSON.stringify({ reputationListId: 19, baseRepValues: [3100, 3000, 2000] }),
        },
        {
          id: 9,
          parent_faction_id: null,
          name_zh: '纳迦',
          name_en: 'Naga',
          description_zh: null,
          side: 0,
          category_id: null,
          detail_json: JSON.stringify({ reputationListId: -1 }),
        },
      ])
      .execute();

    // 阵营的列表屏蔽标记只在检索表：纳迦（无声望条）被屏蔽但详情仍可直达
    await db
      .insertInto('wowdb_search_index')
      .values([
        searchRow('faction', 469, '联盟', 0),
        searchRow('faction', 72, '暴风城', 0),
        searchRow('faction', 9, '纳迦', 1),
      ])
      .execute();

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
          description_zh: '炼金术士可以调配药水。',
          icon: 'trade_alchemy',
        },
        {
          id: 164,
          category_id: 11,
          category_name_zh: '专业',
          category_name_en: 'Professions',
          name_zh: '锻造',
          name_en: 'Blacksmithing',
          description_zh: null,
          icon: 'trade_blacksmithing',
        },
        {
          id: 44,
          category_id: 7,
          category_name_zh: '武器技能',
          category_name_en: 'Weapon Skills',
          name_zh: '剑类武器',
          name_en: 'Swords',
          description_zh: null,
          icon: 'inv_sword_04',
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_events')
      .values([
        {
          id: 1,
          holiday_id: 141,
          name_zh: '暗月马戏团',
          name_en: 'Darkmoon Faire',
          description_zh: '暗月马戏团来到城镇。',
          icon: 'trade_archaeology',
          detail_json: JSON.stringify({
            occurrenceSec: 1209600,
            lengthSec: 259200,
            holidayStage: 0,
            worldEvent: 0,
            announce: 1,
          }),
        },
        {
          id: 2,
          holiday_id: 327,
          name_zh: '新春',
          name_en: 'Lunar Festival',
          description_zh: null,
          icon: 'spell_nature_starfall',
          detail_json: JSON.stringify({
            occurrenceSec: 0,
            lengthSec: 0,
            holidayStage: 0,
            worldEvent: 0,
            announce: 0,
          }),
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_titles')
      .values([
        {
          id: 1,
          name_male_zh: '列兵',
          name_female_zh: '列兵',
          name_en: 'Private',
          side: 0,
          source_json: JSON.stringify({ conditionId: 0, maskId: 0 }),
        },
        {
          id: 2,
          name_male_zh: '侦察兵',
          name_female_zh: '侦察兵',
          name_en: 'Scout',
          side: 0,
          source_json: JSON.stringify({ conditionId: 0, maskId: 0 }),
        },
        {
          id: 3,
          name_male_zh: '百夫长',
          name_female_zh: '百夫长',
          name_en: 'Centurion',
          side: 2,
          source_json: JSON.stringify({ conditionId: 1234, maskId: 56 }),
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_currencies')
      .values([
        {
          id: 42,
          item_id: 29434,
          category_id: 2,
          category_name_zh: '地下城和团本',
          category_name_en: 'Dungeon and Raid',
          name_zh: '正义徽章',
          name_en: 'Badge of Justice',
          icon: 'inv_misc_token_arena',
          description_zh: null,
        },
        {
          id: 1,
          item_id: 0,
          category_id: 1,
          category_name_zh: '竞技场',
          category_name_en: 'Arena',
          name_zh: '竞技场点数',
          name_en: 'Arena Points',
          icon: 'inv_misc_arena_arena_point',
          description_zh: '用于购买竞技场装备。',
        },
      ])
      .execute();
  });

  afterAll(async () => {
    await closeDb();
    await closeRedis();
  });

  // ── 套装 ──

  it('当查询套装列表时应按 ID 升序返回且支持职业 / 类型 / 排序筛选', async () => {
    const all = await request(app).get('/api/v1/item-sets');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.items.map((row: { id: number }) => row.id)).toEqual([1, 2]);
    expect(all.body.items[0]).toEqual({
      id: 1,
      nameZh: '圣光套装',
      nameEn: 'Light Set',
      classMask: 18,
      setType: 'tier',
      minItemLevel: 80,
      maxItemLevel: 80,
      pieceCount: 2,
    });

    const paladin = await request(app).get('/api/v1/item-sets').query({ class: 2 });
    expect(paladin.body.items.map((row: { id: number }) => row.id)).toEqual([1]);

    const warrior = await request(app).get('/api/v1/item-sets').query({ class: 1 });
    expect(warrior.body.items.map((row: { id: number }) => row.id)).toEqual([2]);

    const pvp = await request(app).get('/api/v1/item-sets').query({ setType: 'pvp' });
    expect(pvp.body.items.map((row: { id: number }) => row.id)).toEqual([2]);

    const byIlvl = await request(app).get('/api/v1/item-sets').query({ sort: '-ilvl' });
    expect(byIlvl.body.items.map((row: { id: number }) => row.id)).toEqual([2, 1]);

    const byName = await request(app).get('/api/v1/item-sets').query({ q: '圣光' });
    expect(byName.body.items.map((row: { id: number }) => row.id)).toEqual([1]);
  });

  it.each([
    ['class 超出 1–11', { class: 12 }],
    ['setType 非法', { setType: 'tier9' }],
    ['sort 非法', { sort: 'level' }],
  ])('当套装列表 %s 时应返回 400', async (_case, query) => {
    const response = await request(app).get('/api/v1/item-sets').query(query);
    expect(response.status).toBe(400);
  });

  it('当查询套装详情时应解析部件与加成并命中版本化缓存', async () => {
    const first = await request(app).get('/api/v1/item-sets/1');
    expect(first.status).toBe(200);
    expect(first.body.pieces).toEqual(SET_PIECES.pieces);
    expect(first.body.bonuses).toEqual(SET_BONUSES);
    expect(first.body.requiredSkillId).toBe(0);
    expect(first.body.requiredSkillRank).toBe(0);

    const second = await request(app).get('/api/v1/item-sets/1');
    expect(second.body).toEqual(first.body);
  });

  it('当套装详情的加成为空时应返回空数组', async () => {
    const response = await request(app).get('/api/v1/item-sets/2');
    expect(response.status).toBe(200);
    expect(response.body.pieces).toEqual([]);
    expect(response.body.bonuses).toEqual([]);
  });

  it('当套装 ID 不存在或非法时应分别返回 404 / 400', async () => {
    const missing = await request(app).get('/api/v1/item-sets/999');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    const invalid = await request(app).get('/api/v1/item-sets/abc');
    expect(invalid.status).toBe(400);
  });

  it('当物品行带 item_set_id 时应直接按所属套装返回', async () => {
    const response = await request(app).get('/api/v1/items/8001/item-set');
    expect(response.status).toBe(200);
    expect(response.body.itemSet.id).toBe(1);
    expect(response.body.itemSet.pieces).toHaveLength(2);
  });

  it('当物品行无 item_set_id 时应按套装部件清单兜底反查', async () => {
    const response = await request(app).get('/api/v1/items/8002/item-set');
    expect(response.status).toBe(200);
    expect(response.body.itemSet.id).toBe(1);
  });

  it('当物品不属于任何套装时 itemSet 应为 null', async () => {
    const response = await request(app).get('/api/v1/items/8003/item-set');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ itemSet: null });
  });

  it('当查询不存在物品的套装时应返回 404', async () => {
    const response = await request(app).get('/api/v1/items/9999/item-set');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  // ── 成就 ──

  it('当查询成就列表时应屏蔽统计页计数器并支持分类（含子分类）/ 阵营 / 排序 / 关键词', async () => {
    const all = await request(app).get('/api/v1/achievements');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(3);
    expect(all.body.items.map((row: { id: number }) => row.id)).toEqual([6, 7, 9]);
    expect(all.body.items[1].categoryNameZh).toBe('探索');
    expect(all.body.items[1].parentCategoryId).toBe(81);
    expect(all.body.items[2].parentCategoryId).toBeNull();

    const root = await request(app).get('/api/v1/achievements').query({ category: 81 });
    expect(root.body.items.map((row: { id: number }) => row.id)).toEqual([6, 7, 9]);

    const quests = await request(app).get('/api/v1/achievements').query({ category: 149 });
    expect(quests.body.items.map((row: { id: number }) => row.id)).toEqual([6]);

    const alliance = await request(app).get('/api/v1/achievements').query({ side: 1 });
    expect(alliance.body.items.map((row: { id: number }) => row.id)).toEqual([9]);

    const byPoints = await request(app).get('/api/v1/achievements').query({ sort: '-points' });
    expect(byPoints.body.items.map((row: { id: number }) => row.id)).toEqual([9, 7, 6]);

    const byKeyword = await request(app).get('/api/v1/achievements').query({ q: '探索' });
    expect(byKeyword.body.items.map((row: { id: number }) => row.id)).toEqual([7]);
  });

  it.each([
    ['category 非法', { category: 'abc' }],
    ['side 超出 1–3', { side: 0 }],
    ['sort 非法', { sort: 'reward' }],
  ])('当成就列表 %s 时应返回 400', async (_case, query) => {
    const response = await request(app).get('/api/v1/achievements').query(query);
    expect(response.status).toBe(400);
  });

  it('当查询成就分类树时应按 ui_order 返回并把子分类成就数累加到根分类', async () => {
    const response = await request(app).get('/api/v1/achievements/categories');
    expect(response.status).toBe(200);
    expect(response.body.categories).toEqual([
      { id: 81, parentId: null, nameZh: '综合', nameEn: 'General', uiOrder: 0, count: 3 },
      { id: 149, parentId: 81, nameZh: '任务', nameEn: 'Quests', uiOrder: 1, count: 1 },
      { id: 150, parentId: 81, nameZh: '探索', nameEn: 'Exploration', uiOrder: 2, count: 1 },
    ]);
  });

  it('当查询成就详情时应返回前置成就、按 order_index 排序的标准与 detail_json', async () => {
    const response = await request(app).get('/api/v1/achievements/7');
    expect(response.status).toBe(200);
    expect(response.body.nameZh).toBe('探索东部王国');
    expect(response.body.prevAchievement).toEqual({
      id: 6,
      nameZh: '升级',
      nameEn: 'Level Up',
      points: 10,
      icon: 'Achievement_Level_10',
    });
    expect(response.body.criteria).toEqual([
      {
        id: 2,
        criteriaType: 1,
        assetId: 12,
        quantity: 1,
        descriptionZh: '探索艾尔文森林',
        orderIndex: 0,
      },
      {
        id: 1,
        criteriaType: 1,
        assetId: 1519,
        quantity: 1,
        descriptionZh: '探索暴风城',
        orderIndex: 1,
      },
    ]);
    expect(response.body.detail).toEqual({
      instanceId: 0,
      uiOrder: 2,
      minimumCriteria: 0,
      sharesCriteria: 0,
    });
  });

  it('当成就被列表屏蔽时应仍可直达详情', async () => {
    const response = await request(app).get('/api/v1/achievements/8');
    expect(response.status).toBe(200);
    expect(response.body.nameZh).toBe('统计页计数器');
  });

  it('当成就 ID 不存在或非法时应分别返回 404 / 400', async () => {
    const missing = await request(app).get('/api/v1/achievements/999');
    expect(missing.status).toBe(404);

    const invalid = await request(app).get('/api/v1/achievements/abc');
    expect(invalid.status).toBe(400);
  });

  // ── 阵营 ──

  it('当查询阵营列表时应屏蔽检索表标记的阵营并支持 side / 排序 / 关键词', async () => {
    const all = await request(app).get('/api/v1/factions');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.items.map((row: { id: number }) => row.id)).toEqual([72, 469]);
    expect(all.body.items[0]).toEqual({
      id: 72,
      parentFactionId: 469,
      parentNameZh: '联盟',
      parentNameEn: 'Alliance',
      nameZh: '暴风城',
      nameEn: 'Stormwind City',
      side: 1,
      categoryId: 19,
    });
    expect(all.body.items[1].parentNameZh).toBe('');

    const horde = await request(app).get('/api/v1/factions').query({ side: 2 });
    expect(horde.body.total).toBe(0);

    const desc = await request(app).get('/api/v1/factions').query({ sort: '-id' });
    expect(desc.body.items.map((row: { id: number }) => row.id)).toEqual([469, 72]);

    const byKeyword = await request(app).get('/api/v1/factions').query({ q: '暴风' });
    expect(byKeyword.body.items.map((row: { id: number }) => row.id)).toEqual([72]);
  });

  it('当查询阵营详情时应带父阵营名与声望原值', async () => {
    const response = await request(app).get('/api/v1/factions/72');
    expect(response.status).toBe(200);
    expect(response.body.parentNameZh).toBe('联盟');
    expect(response.body.parentNameEn).toBe('Alliance');
    expect(response.body.descriptionZh).toBe('人类王国的首都。');
    expect(response.body.detail.reputationListId).toBe(19);
    expect(response.body.detail.baseRepValues).toEqual([3100, 3000, 2000]);
  });

  it('当阵营被列表屏蔽时应仍可直达详情', async () => {
    const response = await request(app).get('/api/v1/factions/9');
    expect(response.status).toBe(200);
    expect(response.body.nameZh).toBe('纳迦');
  });

  it('当阵营 ID 不存在或非法时应分别返回 404 / 400', async () => {
    const missing = await request(app).get('/api/v1/factions/999');
    expect(missing.status).toBe(404);

    const invalid = await request(app).get('/api/v1/factions/abc');
    expect(invalid.status).toBe(400);
  });

  // ── 专业 ──

  it('当查询专业列表时应返回分类名并支持分类 / 排序 / 关键词', async () => {
    const all = await request(app).get('/api/v1/skills');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(3);
    expect(all.body.items[0]).toEqual({
      id: 44,
      categoryId: 7,
      categoryNameZh: '武器技能',
      categoryNameEn: 'Weapon Skills',
      nameZh: '剑类武器',
      nameEn: 'Swords',
      icon: 'inv_sword_04',
    });

    const professions = await request(app).get('/api/v1/skills').query({ category: 11 });
    expect(professions.body.items.map((row: { id: number }) => row.id)).toEqual([164, 186]);

    const desc = await request(app).get('/api/v1/skills').query({ sort: '-name' });
    expect(desc.body.items.map((row: { id: number }) => row.id)).toEqual([164, 186, 44]);

    const byKeyword = await request(app).get('/api/v1/skills').query({ q: '炼金' });
    expect(byKeyword.body.items.map((row: { id: number }) => row.id)).toEqual([186]);
  });

  it('当查询专业详情时应返回描述', async () => {
    const response = await request(app).get('/api/v1/skills/186');
    expect(response.status).toBe(200);
    expect(response.body.nameZh).toBe('炼金术');
    expect(response.body.descriptionZh).toBe('炼金术士可以调配药水。');
  });

  it('当查询专业分类聚合时应按分类 ID 升序返回分类名与计数', async () => {
    const response = await request(app).get('/api/v1/skills/categories');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      categories: [
        { id: 7, nameZh: '武器技能', nameEn: 'Weapon Skills', count: 1 },
        { id: 11, nameZh: '专业', nameEn: 'Professions', count: 2 },
      ],
    });
  });

  it('当专业 ID 不存在或非法时应分别返回 404 / 400', async () => {
    const missing = await request(app).get('/api/v1/skills/999');
    expect(missing.status).toBe(404);

    const invalid = await request(app).get('/api/v1/skills/abc');
    expect(invalid.status).toBe(400);
  });

  // ── 事件 ──

  it('当查询事件列表时应支持关键词并按 ID 升序返回', async () => {
    const all = await request(app).get('/api/v1/events');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.items.map((row: { id: number }) => row.id)).toEqual([1, 2]);
    expect(all.body.items[0].detail).toEqual({
      occurrenceSec: 1209600,
      lengthSec: 259200,
      holidayStage: 0,
      worldEvent: 0,
      announce: 1,
    });

    const byKeyword = await request(app).get('/api/v1/events').query({ q: '暗月' });
    expect(byKeyword.body.items.map((row: { id: number }) => row.id)).toEqual([1]);
  });

  it('当查询事件详情时应返回排期原值', async () => {
    const response = await request(app).get('/api/v1/events/2');
    expect(response.status).toBe(200);
    expect(response.body.holidayId).toBe(327);
    expect(response.body.detail.occurrenceSec).toBe(0);
  });

  it('当事件 ID 不存在或非法时应分别返回 404 / 400', async () => {
    const missing = await request(app).get('/api/v1/events/999');
    expect(missing.status).toBe(404);

    const invalid = await request(app).get('/api/v1/events/abc');
    expect(invalid.status).toBe(400);
  });

  // ── 头衔 ──

  it('当查询头衔列表时应支持 side 与关键词（含女性名）', async () => {
    const all = await request(app).get('/api/v1/titles');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(3);
    expect(all.body.items[2]).toEqual({
      id: 3,
      nameMaleZh: '百夫长',
      nameFemaleZh: '百夫长',
      nameEn: 'Centurion',
      side: 2,
    });

    const horde = await request(app).get('/api/v1/titles').query({ side: 2 });
    expect(horde.body.items.map((row: { id: number }) => row.id)).toEqual([3]);

    const byKeyword = await request(app).get('/api/v1/titles').query({ q: 'Scout' });
    expect(byKeyword.body.items.map((row: { id: number }) => row.id)).toEqual([2]);
  });

  it('当查询头衔详情时应返回来源条件', async () => {
    const response = await request(app).get('/api/v1/titles/3');
    expect(response.status).toBe(200);
    expect(response.body.source).toEqual({ conditionId: 1234, maskId: 56 });
  });

  it('当头衔 ID 不存在或非法时应分别返回 404 / 400', async () => {
    const missing = await request(app).get('/api/v1/titles/999');
    expect(missing.status).toBe(404);

    const invalid = await request(app).get('/api/v1/titles/abc');
    expect(invalid.status).toBe(400);
  });

  // ── 货币 ──

  it('当查询货币列表时应返回分类名并支持分类 / 关键词', async () => {
    const all = await request(app).get('/api/v1/currencies');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.items[1]).toEqual({
      id: 42,
      itemId: 29434,
      categoryId: 2,
      categoryNameZh: '地下城和团本',
      categoryNameEn: 'Dungeon and Raid',
      nameZh: '正义徽章',
      nameEn: 'Badge of Justice',
      icon: 'inv_misc_token_arena',
      descriptionZh: null,
    });

    const arena = await request(app).get('/api/v1/currencies').query({ category: 1 });
    expect(arena.body.items.map((row: { id: number }) => row.id)).toEqual([1]);

    const byKeyword = await request(app).get('/api/v1/currencies').query({ q: '正义' });
    expect(byKeyword.body.items.map((row: { id: number }) => row.id)).toEqual([42]);
  });

  it('当查询货币详情时应与列表行同构', async () => {
    const response = await request(app).get('/api/v1/currencies/1');
    expect(response.status).toBe(200);
    expect(response.body.descriptionZh).toBe('用于购买竞技场装备。');
  });

  it('当查询货币分类聚合时应按分类 ID 升序返回分类名与计数', async () => {
    const response = await request(app).get('/api/v1/currencies/categories');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      categories: [
        { id: 1, nameZh: '竞技场', nameEn: 'Arena', count: 1 },
        { id: 2, nameZh: '地下城和团本', nameEn: 'Dungeon and Raid', count: 1 },
      ],
    });
  });

  it('当货币 ID 不存在或非法时应分别返回 404 / 400', async () => {
    const missing = await request(app).get('/api/v1/currencies/999');
    expect(missing.status).toBe(404);

    const invalid = await request(app).get('/api/v1/currencies/abc');
    expect(invalid.status).toBe(400);
  });

  it('当访问字典域下未知子路由时应返回 404', async () => {
    const response = await request(app).get('/api/v1/item-sets/1/pieces');
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: '资源不存在' } });
  });
});
