import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { CU_FLAGS, SOURCE_MASK } from '@acore-wowdb/shared';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../src/app.js';
import { env, pgConn } from '../src/config/env.js';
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

describe('REST / Tooltip API 真实库与 Redis 集成测试', () => {
  const app = createApp({ publicDir: null });

  beforeAll(async () => {
    if (!pgConn.database.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_PG_URL 指向 ${pgConn.database}`,
      );
    }

    resetCacheVersionForTest();
    clearDynamicTooltipCacheForTest();
    await clearTestRedisKeys();

    const redis = getRedis();
    await redis.set(`${env.REDIS_KEY_PREFIX}version`, 'test-v1');

    const db = getDb();
    await db.deleteFrom('wowdb_item_sources').execute();
    // 全站搜索断言按「检索表只有本用例种子」计数，必须清掉其它集成用例遗留的各类型行
    await db.deleteFrom('wowdb_search_index').execute();
    await db.deleteFrom('wowdb_items').execute();
    await db.deleteFrom('wowdb_loot_index').where('loot_type', '=', 'disenchant').execute();
    // Tooltip 占位回退（法术 #id / 附魔 #id）与批量接口「未知键丢弃」断言依赖这两张表无对应行；
    // make test-integration 先跑 apps/sync 的真实切表用例，会把真实法术 / 附魔留在这张共享测试库里
    await db.deleteFrom('wowdb_spells').execute();
    await db.deleteFrom('wowdb_item_enchants').execute();

    await db
      .insertInto('wowdb_items')
      .values([
        {
          id: 49623,
          name_zh: '影之哀伤',
          name_en: 'Shadowmourne',
          description_zh: '霜之哀伤的镜像',
          description_en: null,
          icon: 'inv_axe_113',
          display_id: 65153,
          quality: 5,
          item_class: 2,
          item_subclass: 1,
          inventory_type: 17,
          item_level: 284,
          required_level: 80,
          bonding: 1,
          allowable_class_mask: 35,
          allowable_race_mask: 0xffffffff,
          item_set_id: null,
          source_mask: 0,
          armor: 0,
          dps: 344.05,
          delay: 3700,
          stat_str: 223,
          stat_agi: 0,
          stat_sta: 198,
          stat_int: 0,
          stat_spi: 0,
          stat_sp: 0,
          stat_ap: 0,
          stat_crit: 114,
          stat_haste: 0,
          stat_hit: 0,
          stat_arp: 114,
          stat_resil: 0,
          cu_flags: CU_FLAGS.UNAVAILABLE,
          detail_json: JSON.stringify({
            sellPrice: 504762,
            disenchantId: 48,
            requiredDisenchantSkill: 375,
            maxCount: 1,
            maxDurability: 145,
            socketBonusSpellId: 3312,
            sockets: [
              { color: 2, content: 0 },
              { color: 2, content: 0 },
              { color: 2, content: 0 },
            ],
            spells: [
              {
                id: 71903,
                trigger: 1,
                charges: 0,
                ppmRate: 0,
                cooldown: -1,
                category: 0,
                categoryCooldown: -1,
              },
            ],
            statList: [
              { type: 4, value: 223 },
              { type: 7, value: 198 },
              { type: 32, value: 114 },
              { type: 44, value: 114 },
            ],
            weapon: { damages: [{ min: 954, max: 1592, type: 0 }], delay: 3700 },
            resistances: null,
          }),
        },
        {
          id: 50730,
          name_zh: '格罗萨格，白银之手骑士团圣剑',
          name_en: 'Glorenzelg, High-Blade of the Silver Hand',
          description_zh: null,
          description_en: null,
          icon: 'inv_sword_153',
          display_id: 65000,
          quality: 4,
          item_class: 2,
          item_subclass: 8,
          inventory_type: 17,
          item_level: 284,
          required_level: 80,
          bonding: 1,
          allowable_class_mask: 0xffffffff,
          allowable_race_mask: 0xffffffff,
          item_set_id: null,
          source_mask: SOURCE_MASK.DROP,
          armor: 0,
          dps: 344.17,
          delay: 3600,
          stat_str: 198,
          stat_agi: 0,
          stat_sta: 222,
          stat_int: 0,
          stat_spi: 0,
          stat_sp: 0,
          stat_ap: 0,
          stat_crit: 122,
          stat_haste: 0,
          stat_hit: 0,
          stat_arp: 0,
          stat_resil: 0,
          cu_flags: 0,
          detail_json: JSON.stringify({
            sellPrice: 410000,
            statList: [
              { type: 4, value: 198 },
              { type: 7, value: 222 },
              { type: 32, value: 122 },
            ],
            weapon: { damages: [{ min: 929, max: 1549, type: 0 }], delay: 3600 },
          }),
        },
        {
          id: 19019,
          name_zh: '联盟试炼护符',
          name_en: 'Alliance Trial Talisman',
          description_zh: null,
          description_en: null,
          icon: 'inv_jewelry_trinket_04',
          display_id: 65153,
          quality: 4,
          item_class: 4,
          item_subclass: 0,
          inventory_type: 12,
          item_level: 200,
          required_level: 60,
          bonding: 1,
          allowable_class_mask: 0xffffffff,
          // 源库联盟专属坐骑的真实掩码（RACEMASK_ALL_ALLIANCE）
          allowable_race_mask: 1101,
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
        },
        {
          id: 34335,
          name_zh: '无模型测试物品',
          name_en: 'Modelless Test Item',
          description_zh: null,
          description_en: null,
          icon: 'inv_misc_questionmark',
          display_id: 0,
          quality: 2,
          item_class: 0,
          item_subclass: 0,
          inventory_type: 0,
          item_level: 1,
          required_level: 0,
          bonding: 0,
          allowable_class_mask: 0xffffffff,
          allowable_race_mask: 0,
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
        },
        {
          id: 999901,
          name_zh: '[PH] 测试占位武器',
          name_en: '[PH] Debug Weapon',
          description_zh: null,
          description_en: null,
          icon: 'inv_sword_01',
          display_id: 65153,
          quality: 1,
          item_class: 2,
          item_subclass: 7,
          inventory_type: 13,
          item_level: 999,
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
          cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
          detail_json: null,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_item_sources')
      .values([
        {
          item_id: 50730,
          source_type: 'drop',
          ref_type: 'creature',
          ref_id: 39168,
          difficulty_tag: '',
          zone_id: null,
          drop_chance: 20.99,
          extra_json: JSON.stringify({
            refNameZh: '巫妖王',
            refNameEn: 'The Lich King',
            refLevel: 83,
          }),
        },
        {
          item_id: 50730,
          source_type: 'drop',
          ref_type: 'creature',
          ref_id: 36597,
          difficulty_tag: '10n',
          zone_id: null,
          drop_chance: 5.5,
          extra_json: JSON.stringify({
            refNameZh: '巫妖王（普通）',
            refNameEn: 'The Lich King',
            refLevel: 83,
          }),
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_search_index')
      .values([
        {
          entity_type: 'item',
          entity_id: 49623,
          name_zh: '影之哀伤',
          name_en: 'Shadowmourne',
          sub_text_zh: '双手斧',
          icon: 'inv_axe_113',
          quality: 5,
          item_level: 284,
          req_level: 80,
          cu_flags: CU_FLAGS.UNAVAILABLE,
          popularity: 417,
        },
        {
          entity_type: 'item',
          entity_id: 50730,
          name_zh: '格罗萨格，白银之手骑士团圣剑',
          name_en: 'Glorenzelg, High-Blade of the Silver Hand',
          sub_text_zh: '双手剑',
          icon: 'inv_sword_153',
          quality: 4,
          item_level: 284,
          req_level: 80,
          cu_flags: 0,
          popularity: 415,
        },
        {
          entity_type: 'item',
          entity_id: 999901,
          name_zh: '[PH] 测试占位武器',
          name_en: '[PH] Debug Weapon',
          sub_text_zh: '单手剑',
          icon: 'inv_sword_01',
          quality: 1,
          item_level: 999,
          req_level: 0,
          cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW | CU_FLAGS.UNAVAILABLE,
          popularity: 0,
        },
        {
          entity_type: 'item',
          entity_id: 19019,
          name_zh: '联盟试炼护符',
          name_en: 'Alliance Trial Talisman',
          sub_text_zh: '饰品',
          icon: 'inv_jewelry_trinket_04',
          quality: 4,
          item_level: 200,
          req_level: 60,
          cu_flags: 0,
          popularity: 10,
        },
        {
          entity_type: 'item',
          entity_id: 34335,
          name_zh: '无模型测试物品',
          name_en: 'Modelless Test Item',
          sub_text_zh: '杂项',
          icon: 'inv_misc_questionmark',
          quality: 2,
          item_level: 1,
          req_level: 0,
          cu_flags: 0,
          popularity: 0,
        },
        {
          entity_type: 'npc',
          entity_id: 900011,
          name_zh: '希尔斯布莱德农民',
          name_en: 'Hillsbrad Farmer',
          sub_text_zh: '人形生物',
          icon: '',
          quality: 0,
          item_level: 20,
          req_level: 0,
          cu_flags: 0,
          popularity: 120,
        },
        {
          entity_type: 'npc',
          entity_id: 900012,
          name_zh: '希尔斯布莱德步兵',
          name_en: 'Hillsbrad Footman',
          sub_text_zh: '人形生物',
          icon: '',
          quality: 0,
          item_level: 20,
          req_level: 0,
          cu_flags: 0,
          popularity: 90,
        },
      ])
      .execute();

    // 影之哀伤（disenchantId=48）的分解产物：掉率降序
    await db
      .insertInto('wowdb_loot_index')
      .values([
        {
          loot_type: 'disenchant',
          source_id: 48,
          item_id: 19019,
          drop_chance: 20,
          min_count: 1,
          max_count: 2,
          loot_mode: 1,
          difficulty_tag: '',
          is_quest_required: false,
          reference_chain: null,
          condition_desc: null,
        },
        {
          loot_type: 'disenchant',
          source_id: 48,
          item_id: 34335,
          drop_chance: 100,
          min_count: 1,
          max_count: 3,
          loot_mode: 1,
          difficulty_tag: '',
          is_quest_required: false,
          reference_chain: null,
          condition_desc: null,
        },
      ])
      .execute();
  });

  afterAll(async () => {
    await clearTestRedisKeys();
    await closeRedis();
    await closeDb();
  });

  describe('GET /api/v1/items', () => {
    it('当查询物品列表时应排除 EXCLUDE_FOR_LISTVIEW 项并支持筛选与排序', async () => {
      const res = await request(app).get('/api/v1/items?sort=-quality');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(4);
      expect(res.body.items.map((item: { id: number }) => item.id)).toEqual([
        49623, 50730, 19019, 34335,
      ]);
      expect(res.body.items[0].allowableRaceMask).toBe(-1);
      expect(res.body.items[2].allowableRaceMask).toBe(1101);
    });

    it.each([
      { query: { quality: '4,5,4' }, ids: [49623, 50730, 19019] },
      { query: { quality: '5' }, ids: [49623] },
      { query: { slot: '17' }, ids: [49623, 50730] },
      { query: { side: 'alliance' }, ids: [19019] },
      { query: { side: 'horde' }, ids: [] },
      { query: { side: 'both' }, ids: [49623, 50730, 34335] },
      { query: { minReqLevel: '80' }, ids: [49623, 50730] },
      { query: { maxReqLevel: '60' }, ids: [19019, 34335] },
      { query: { minReqLevel: '1', maxReqLevel: '60', side: 'alliance' }, ids: [19019] },
    ])('当传入筛选 $query 时应只返回 $ids', async ({ query, ids }) => {
      const res = await request(app).get('/api/v1/items').query(query);

      expect(res.status).toBe(200);
      expect(res.body.items.map((item: { id: number }) => item.id)).toEqual(ids);
    });

    it.each([
      { query: { quality: '8' } },
      { query: { slot: '29' } },
      { query: { side: 'neutral' } },
      { query: { minReqLevel: '81' } },
    ])('当传入非法筛选 $query 时应返回 400 BAD_REQUEST', async ({ query }) => {
      const res = await request(app).get('/api/v1/items').query(query);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });

    it.each([
      { query: { minIlvl: '300', maxIlvl: '200' } },
      { query: { minReqLevel: '70', maxReqLevel: '60' } },
    ])('当区间下限大于上限 $query 时应返回 400 BAD_REQUEST', async ({ query }) => {
      const res = await request(app).get('/api/v1/items').query(query);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('GET /api/v1/items/:id/same-model', () => {
    it('当查询同模型时应返回共享 display_id 的可见物品并按装等降序、排除自身与占位项', async () => {
      const res = await request(app).get('/api/v1/items/49623/same-model');

      expect(res.status).toBe(200);
      expect(res.body.items.map((item: { id: number }) => item.id)).toEqual([19019]);
      expect(res.body.items[0].nameZh).toBe('联盟试炼护符');
    });

    it('当物品 display_id 为 0 时应返回空数组', async () => {
      const res = await request(app).get('/api/v1/items/34335/same-model');

      expect(res.status).toBe(200);
      expect(res.body.items).toEqual([]);
    });

    it('当物品不存在或 ID 非法时应分别返回 404 与 400', async () => {
      const notFound = await request(app).get('/api/v1/items/7777777/same-model');
      expect(notFound.status).toBe(404);

      const badId = await request(app).get('/api/v1/items/abc/same-model');
      expect(badId.status).toBe(400);
    });
  });

  describe('GET /api/v1/items/:id/disenchant', () => {
    it('当物品有 DisenchantID 时应按掉率降序返回 loot_index 中的分解产物', async () => {
      const res = await request(app).get('/api/v1/items/49623/disenchant');

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.items[0]).toMatchObject({
        itemId: 34335,
        nameZh: '无模型测试物品',
        dropChance: 100,
        minCount: 1,
        maxCount: 3,
        isQuestRequired: false,
      });
      expect(res.body.items[1]).toMatchObject({
        itemId: 19019,
        nameZh: '联盟试炼护符',
        dropChance: 20,
      });
    });

    it('当物品 DisenchantID 为 0 时应返回空数组且不查 loot_index', async () => {
      const res = await request(app).get('/api/v1/items/50730/disenchant');

      expect(res.status).toBe(200);
      expect(res.body.items).toEqual([]);
    });

    it('当物品不存在或 ID 非法时应分别返回 404 与 400', async () => {
      const notFound = await request(app).get('/api/v1/items/7777777/disenchant');
      expect(notFound.status).toBe(404);

      const badId = await request(app).get('/api/v1/items/abc/disenchant');
      expect(badId.status).toBe(400);
    });
  });

  describe('GET /api/v1/items/:id 与 /sources', () => {
    it('当按 ID 直达查询时应返回详情，且占位隐藏项仍可直达访问', async () => {
      const legendary = await request(app).get('/api/v1/items/49623');
      expect(legendary.status).toBe(200);
      expect(legendary.body.nameZh).toBe('影之哀伤');
      expect(legendary.body.stats.arp).toBe(114);
      expect(legendary.body.detail.sockets).toHaveLength(3);

      const hidden = await request(app).get('/api/v1/items/999901');
      expect(hidden.status).toBe(200);
      expect(hidden.body.nameZh).toBe('[PH] 测试占位武器');
    });

    it('当查询物品来源时应按掉率降序返回拍平后的来源行', async () => {
      const res = await request(app).get('/api/v1/items/50730/sources?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items[0]).toMatchObject({
        sourceType: 'drop',
        refId: 39168,
        dropChance: 20.99,
        refNameZh: '巫妖王',
        refLevel: 83,
      });
    });

    it('当物品不存在或 ID 非法时应分别返回 404 与 400', async () => {
      const notFound = await request(app).get('/api/v1/items/7777777');
      expect(notFound.status).toBe(404);
      expect(notFound.body.error.code).toBe('NOT_FOUND');

      const badId = await request(app).get('/api/v1/items/abc');
      expect(badId.status).toBe(400);
      expect(badId.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('GET /api/v1/search', () => {
    it('当按中文、英文或数字 ID 搜索时应命中并排除占位项', async () => {
      const zhRes = await request(app).get('/api/v1/search').query({ q: '影之哀伤' });
      expect(zhRes.status).toBe(200);
      expect(zhRes.body.items[0]?.entityId).toBe(49623);

      const enRes = await request(app).get('/api/v1/search').query({ q: 'Glorenzelg' });
      expect(enRes.status).toBe(200);
      expect(enRes.body.items[0]?.entityId).toBe(50730);

      const hiddenRes = await request(app).get('/api/v1/search').query({ q: '测试占位' });
      expect(hiddenRes.status).toBe(200);
      expect(hiddenRes.body.total).toBe(0);
    });
  });

  describe('GET /api/v1/search/suggest', () => {
    it('当输入中文前缀时应返回联想并排除占位项', async () => {
      const res = await request(app).get('/api/v1/search/suggest').query({ q: '影之' });

      expect(res.status).toBe(200);
      expect(res.body.suggestions.map((hit: { entityId: number }) => hit.entityId)).toEqual([
        49623,
      ]);
      expect(res.body.suggestions[0]).toMatchObject({
        entityType: 'item',
        nameZh: '影之哀伤',
        nameEn: 'Shadowmourne',
        quality: 5,
      });
    });

    it('当输入英文前缀时应命中英文名', async () => {
      const res = await request(app).get('/api/v1/search/suggest').query({ q: 'Shad' });

      expect(res.status).toBe(200);
      expect(res.body.suggestions.map((hit: { entityId: number }) => hit.entityId)).toEqual([
        49623,
      ]);
    });

    it('当输入数字 ID 时应直达该实体并优先于名称匹配', async () => {
      const res = await request(app).get('/api/v1/search/suggest').query({ q: '34335' });

      expect(res.status).toBe(200);
      expect(res.body.suggestions[0]).toMatchObject({ entityType: 'item', entityId: 34335 });
    });

    it('当关键词命中多个类型时应合并返回且不超过 10 条', async () => {
      const res = await request(app).get('/api/v1/search/suggest').query({ q: '希尔斯布莱德' });

      expect(res.status).toBe(200);
      expect(res.body.suggestions).toHaveLength(2);
      expect(res.body.suggestions.map((hit: { entityId: number }) => hit.entityId)).toEqual([
        900011, 900012,
      ]);
      expect(
        res.body.suggestions.every((hit: { entityType: string }) => hit.entityType === 'npc'),
      ).toBe(true);
    });

    it.each([{ q: '' }, { q: 'x'.repeat(51) }])('当关键词非法 $q 时应返回 400', async (query) => {
      const res = await request(app).get('/api/v1/search/suggest').query(query);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('GET /api/v1/search/overview', () => {
    it('当关键词命中多类型时应按 entity_type 分组返回总数与首页行', async () => {
      const res = await request(app).get('/api/v1/search/overview').query({ q: '希尔斯布莱德' });

      expect(res.status).toBe(200);
      expect(res.body.groups).toHaveLength(1);
      expect(res.body.groups[0].entityType).toBe('npc');
      expect(res.body.groups[0].total).toBe(2);
      expect(res.body.groups[0].items.map((hit: { entityId: number }) => hit.entityId)).toEqual([
        900011, 900012,
      ]);
    });

    it('当关键词无命中时应返回空分组', async () => {
      const res = await request(app).get('/api/v1/search/overview').query({ q: '不存在的关键词' });

      expect(res.status).toBe(200);
      expect(res.body.groups).toEqual([]);
    });

    it('当缺少关键词时应返回 400', async () => {
      const res = await request(app).get('/api/v1/search/overview');

      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/tooltip/*', () => {
    it('当请求基础 Tooltip 时应放行开放 CORS 并写入版本化 Redis 缓存；带动态参数时不落 Redis', async () => {
      const baseRes = await request(app).get('/api/v1/tooltip/item/49623');
      expect(baseRes.status).toBe(200);
      expect(baseRes.headers['access-control-allow-origin']).toBe('*');
      expect(baseRes.body.key).toBe('item:49623');
      expect(baseRes.body.url).toBe(`${env.PUBLIC_BASE_URL}/item/49623`);
      expect(baseRes.body.lines).toContainEqual({
        text: '装备：使你的护甲穿透等级提高 114 点。（8.15% @ 等级 80）',
        color: '#1eff00',
        small: '（8.15% @ 等级 80）',
      });

      const redis = getRedis();
      const cachedBase = await redis.get(`${env.REDIS_KEY_PREFIX}tooltip:item:49623:test-v1`);
      expect(cachedBase).not.toBeNull();

      const dynRes = await request(app).get(
        '/api/v1/tooltip/item/49623?ench=3368&gems=40111:40111:0',
      );
      expect(dynRes.status).toBe(200);
      expect(dynRes.body.lines).toContainEqual({ text: '附魔：#3368', color: '#1eff00' });
      expect(dynRes.body.lines).toContainEqual({
        text: '红色插槽：宝石 #40111',
        color: '#9d9d9d',
        socket: 'red',
      });

      const dynamicKeys = await redis.keys(`${env.REDIS_KEY_PREFIX}tooltip:*ench*`);
      expect(dynamicKeys).toHaveLength(0);
    });

    it('当批量查询 tooltip/batch 时应去重返回数组并拒绝非法或超限键', async () => {
      const okRes = await request(app).get(
        '/api/v1/tooltip/batch?keys=item:49623,item:50730,item:49623,spell:1',
      );
      expect(okRes.status).toBe(200);
      expect(okRes.body).toEqual([
        { key: 'item:49623', nameZh: '影之哀伤', quality: 5, icon: 'inv_axe_113' },
        {
          key: 'item:50730',
          nameZh: '格罗萨格，白银之手骑士团圣剑',
          quality: 4,
          icon: 'inv_sword_153',
        },
      ]);

      const badRes = await request(app).get('/api/v1/tooltip/batch?keys=item-bad');
      expect(badRes.status).toBe(400);
    });
  });

  describe('静态 SPA 托管与 API 404 隔离', () => {
    it('当存在构建目录时非 API 路由回落 index.html，而 /api 未知路径仍返回 JSON 404', async () => {
      const tmpPublic = mkdtempSync(path.join(tmpdir(), 'wowdb-spa-'));
      try {
        writeFileSync(path.join(tmpPublic, 'index.html'), '<!doctype html><div id="root"></div>');
        const spaApp = createApp({ publicDir: tmpPublic });

        const pageRes = await request(spaApp).get('/items');
        expect(pageRes.status).toBe(200);
        expect(pageRes.text).toContain('<div id="root"></div>');

        const api404 = await request(spaApp).get('/api/v1/unknown');
        expect(api404.status).toBe(404);
        expect(api404.body).toEqual({ error: { code: 'NOT_FOUND', message: '资源不存在' } });
      } finally {
        rmSync(tmpPublic, { recursive: true, force: true });
      }
    });
  });
});
