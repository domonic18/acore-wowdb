import type { CreaturesTable, ItemsTable } from '@acore-wowdb/db';
import { CU_FLAGS } from '@acore-wowdb/shared';
import type { Insertable } from 'kysely';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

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

function makeItemRow(
  id: number,
  nameZh: string,
  overrides: Partial<Insertable<ItemsTable>> = {},
): Insertable<ItemsTable> {
  return {
    id,
    name_zh: nameZh,
    name_en: '',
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
    name_en: '',
    sub_name_zh: '',
    sub_name_en: '',
    icon: '',
    display_id: 1000,
    min_level: 30,
    max_level: 30,
    rank_type: 0,
    creature_type: 7,
    family_id: 0,
    faction_id: 35,
    side: 0,
    npc_flags: 0,
    zone_id: null,
    base_creature_id: null,
    difficulty_ids_json: null,
    is_boss: false,
    cu_flags: 0,
    detail_json: null,
    ...overrides,
  };
}

describe('世界（区域 / 物体 / 商人）REST + Tooltip 真实库与 Redis 集成测试', () => {
  const app = createApp({ publicDir: null });

  beforeAll(async () => {
    if (!env.WOWDB_PG_DATABASE.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_PG_DATABASE=${env.WOWDB_PG_DATABASE}`,
      );
    }

    resetCacheVersionForTest();
    clearDynamicTooltipCacheForTest();
    await clearTestRedisKeys();

    const redis = getRedis();
    await redis.set(`${env.REDIS_KEY_PREFIX}version`, 'test-v1');

    const db = getDb();
    await db
      .deleteFrom('wowdb_loot_index')
      .where('loot_type', 'in', ['gameobject', 'item'])
      .execute();
    await db.deleteFrom('wowdb_spawns').execute();
    await db.deleteFrom('wowdb_vendors').execute();
    await db.deleteFrom('wowdb_item_extended_costs').execute();
    await db
      .deleteFrom('wowdb_search_index')
      .where('entity_type', 'in', ['zone', 'object'])
      .execute();
    await db.deleteFrom('wowdb_objects').execute();
    await db.deleteFrom('wowdb_zones').execute();
    await db.deleteFrom('wowdb_creatures').execute();
    await db.deleteFrom('wowdb_items').execute();

    await db
      .insertInto('wowdb_zones')
      .values([
        {
          id: 12,
          map_id: 0,
          parent_zone_id: null,
          name_zh: '东部王国',
          name_en: 'Eastern Kingdoms',
          zone_type: 'outdoor',
          continent_id: null,
          min_level: 1,
          max_level: 60,
          floor_count: 0,
          expansion: 0,
          disabled: false,
          detail_json: JSON.stringify({ mapNameZh: '东部王国', mapDirectory: 'Azeroth' }),
        },
        {
          id: 1519,
          map_id: 0,
          parent_zone_id: 12,
          name_zh: '艾尔文森林',
          name_en: 'Elwynn Forest',
          zone_type: 'outdoor',
          continent_id: 0,
          min_level: 1,
          max_level: 20,
          floor_count: 0,
          expansion: 0,
          disabled: false,
          detail_json: JSON.stringify({
            areaBit: 36,
            explorationLevel: 5,
            areaLevel: 10,
            factionGroupMask: 2,
            ambienceId: 123,
            zoneMusic: 456,
            mapNameZh: '东部王国',
            mapDirectory: 'Azeroth',
            hasMapTexture: true,
          }),
        },
        {
          id: 9767,
          map_id: 0,
          parent_zone_id: 1519,
          name_zh: '闪金镇',
          name_en: 'Goldshire',
          zone_type: 'outdoor',
          continent_id: 0,
          min_level: 5,
          max_level: 10,
          floor_count: 0,
          expansion: 0,
          disabled: false,
          detail_json: JSON.stringify({ mapNameZh: '东部王国', hasMapTexture: true }),
        },
        {
          id: 2257,
          map_id: 0,
          parent_zone_id: null,
          name_zh: '血色修道院',
          name_en: 'Scarlet Monastery',
          zone_type: 'dungeon',
          continent_id: null,
          min_level: 26,
          max_level: 45,
          floor_count: 4,
          expansion: 0,
          disabled: false,
          detail_json: null,
        },
        {
          id: 4812,
          map_id: 631,
          parent_zone_id: null,
          name_zh: '冰冠堡垒',
          name_en: 'Icecrown Citadel',
          zone_type: 'raid',
          continent_id: null,
          min_level: 80,
          max_level: 83,
          floor_count: 4,
          expansion: 2,
          disabled: false,
          detail_json: JSON.stringify({
            areaLevel: 80,
            maxPlayers: 25,
            mapNameZh: '冰冠堡垒',
            entranceMap: 571,
            entranceX: 7878.5,
            entranceY: 2090.5,
          }),
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_items')
      .values([
        makeItemRow(2770, '铜矿石'),
        makeItemRow(2835, '粗糙的石头'),
        makeItemRow(4638, '秘银箱', { item_class: 1, quality: 1 }),
        makeItemRow(1206, '青绿石', { quality: 2, icon: 'inv_misc_gem_emerald_01' }),
      ])
      .execute();

    await db
      .insertInto('wowdb_creatures')
      .values([
        makeCreatureRow(700101, '布莱恩·铜炉', {
          sub_name_zh: '贸易供应商',
          npc_flags: 0x00000080,
          zone_id: 1519,
          side: 1,
          detail_json: JSON.stringify({
            typeNameZh: '人型生物',
            factionNameZh: '铁炉堡',
            reaction: { alliance: 'friendly', horde: 'neutral' },
          }),
        }),
        makeCreatureRow(700102, '卡隆·石拳', {
          sub_name_zh: '矿石商',
          npc_flags: 0x00000080,
          zone_id: 1519,
          side: 2,
          detail_json: JSON.stringify({
            typeNameZh: '人型生物',
            factionNameZh: '奥格瑞玛',
            reaction: { alliance: 'hostile', horde: 'friendly' },
          }),
        }),
        makeCreatureRow(700103, '[PH] 测试隐藏商人', {
          npc_flags: 0x00000080,
          zone_id: 1519,
          cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
        }),
      ])
      .execute();

    await db
      .insertInto('wowdb_objects')
      .values([
        {
          id: 1731,
          name_zh: '铜矿脉',
          name_en: 'Copper Vein',
          object_type: 3,
          display_id: 0,
          req_skill_id: 756,
          req_skill_value: 1,
          zone_id: null,
          cu_flags: 0,
          detail_json: JSON.stringify({
            lockId: 38,
            lootId: 1731,
            reqSkillNameZh: '采矿',
            iconName: '采矿',
            data: [38, 1731, 0, -1, 0, 0, 0, 0, 0, 0],
          }),
        },
        {
          id: 4004,
          name_zh: '上锁的铁箱',
          name_en: 'Locked Iron Chest',
          object_type: 3,
          display_id: 0,
          req_skill_id: 242,
          req_skill_value: 75,
          zone_id: 1519,
          cu_flags: 0,
          detail_json: JSON.stringify({
            lockId: 36,
            lootId: 4004,
            reqSkillNameZh: '开锁',
            castBarCaptionZh: '上锁',
            iconName: 'Loot',
          }),
        },
        {
          id: 1955,
          name_zh: '闪金镇信箱',
          name_en: 'Goldshire Mailbox',
          object_type: 19,
          display_id: 0,
          req_skill_id: 0,
          req_skill_value: 0,
          zone_id: 1519,
          cu_flags: 0,
          detail_json: JSON.stringify({ iconName: 'mail' }),
        },
        {
          id: 999903,
          name_zh: '[PH] 测试触发器',
          name_en: '[PH] Debug Trigger',
          object_type: 0,
          display_id: 0,
          req_skill_id: 0,
          req_skill_value: 0,
          zone_id: null,
          cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
          detail_json: null,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_spawns')
      .values([
        {
          entity_type: 'creature',
          entity_id: 700101,
          guid: 910001,
          map_id: 0,
          zone_id: 1519,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: -9464.0,
          world_y: 63.0,
          world_z: 56.0,
          respawn_sec: 300,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'creature',
          entity_id: 700101,
          guid: 910002,
          map_id: 0,
          zone_id: 1519,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: -9400.0,
          world_y: 100.0,
          world_z: 58.0,
          respawn_sec: null,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'creature',
          entity_id: 700102,
          guid: 910003,
          map_id: 0,
          zone_id: 9767,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: -9460.0,
          world_y: 70.0,
          world_z: 56.0,
          respawn_sec: 300,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'creature',
          entity_id: 700103,
          guid: 910004,
          map_id: 0,
          zone_id: 1519,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: -9450.0,
          world_y: 75.0,
          world_z: 56.0,
          respawn_sec: 300,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'gameobject',
          entity_id: 1731,
          guid: 900001,
          map_id: 0,
          zone_id: 1519,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: -9400.0,
          world_y: 1200.0,
          world_z: 98.0,
          respawn_sec: 300,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'gameobject',
          entity_id: 1731,
          guid: 900002,
          map_id: 0,
          zone_id: 9767,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: -9600.0,
          world_y: 900.0,
          world_z: 70.0,
          respawn_sec: 300,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'gameobject',
          entity_id: 4004,
          guid: 900003,
          map_id: 0,
          zone_id: 1519,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: -9700.0,
          world_y: 1100.0,
          world_z: 100.0,
          respawn_sec: 3600,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'gameobject',
          entity_id: 1955,
          guid: 900004,
          map_id: 0,
          zone_id: 1519,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: -9450.0,
          world_y: 80.0,
          world_z: 57.0,
          respawn_sec: null,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'gameobject',
          entity_id: 999903,
          guid: 900005,
          map_id: 0,
          zone_id: 1519,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: -9455.0,
          world_y: 85.0,
          world_z: 57.0,
          respawn_sec: null,
          spawn_mask: 1,
          phase_mask: 1,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_item_extended_costs')
      .values({
        id: 15,
        honor_points: 12000,
        arena_points: 0,
        req_arena_rating: 0,
        req_items_json: JSON.stringify([{ itemId: 4306, count: 1 }]),
      })
      .execute();

    await db
      .insertInto('wowdb_vendors')
      .values([
        {
          creature_id: 700101,
          item_id: 2770,
          extended_cost_id: 0,
          max_count: 0,
          incr_time_sec: 0,
          buy_price: 500,
        },
        {
          creature_id: 700101,
          item_id: 2835,
          extended_cost_id: 0,
          max_count: 10,
          incr_time_sec: 3600,
          buy_price: 100,
        },
        {
          creature_id: 700102,
          item_id: 2770,
          extended_cost_id: 15,
          max_count: 1,
          incr_time_sec: 86400,
          buy_price: 0,
        },
        {
          creature_id: 700103,
          item_id: 2770,
          extended_cost_id: 0,
          max_count: 0,
          incr_time_sec: 0,
          buy_price: 1,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_loot_index')
      .values([
        {
          loot_type: 'gameobject',
          source_id: 1731,
          item_id: 2770,
          drop_chance: 100,
          min_count: 1,
          max_count: 2,
          loot_mode: 1,
          difficulty_tag: '',
          is_quest_required: false,
          reference_chain: null,
          condition_desc: null,
        },
        {
          loot_type: 'gameobject',
          source_id: 1731,
          item_id: 2835,
          drop_chance: 20,
          min_count: 1,
          max_count: 1,
          loot_mode: 1,
          difficulty_tag: '',
          is_quest_required: false,
          reference_chain: null,
          condition_desc: null,
        },
        {
          loot_type: 'gameobject',
          source_id: 4004,
          item_id: 1206,
          drop_chance: 35,
          min_count: 1,
          max_count: 1,
          loot_mode: 1,
          difficulty_tag: '',
          is_quest_required: false,
          reference_chain: null,
          condition_desc: null,
        },
        {
          loot_type: 'item',
          source_id: 4638,
          item_id: 1206,
          drop_chance: 35,
          min_count: 1,
          max_count: 1,
          loot_mode: 1,
          difficulty_tag: '',
          is_quest_required: false,
          reference_chain: null,
          condition_desc: null,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_search_index')
      .values([
        {
          entity_type: 'zone',
          entity_id: 1519,
          name_zh: '艾尔文森林',
          name_en: 'Elwynn Forest',
          sub_text_zh: '',
          icon: '',
          quality: -1,
          item_level: 0,
          req_level: 0,
          cu_flags: 0,
          popularity: 900,
        },
        {
          entity_type: 'object',
          entity_id: 1731,
          name_zh: '铜矿脉',
          name_en: 'Copper Vein',
          sub_text_zh: '',
          icon: '',
          quality: -1,
          item_level: 0,
          req_level: 0,
          cu_flags: 0,
          popularity: 300,
        },
      ])
      .execute();
  });

  afterAll(async () => {
    await clearTestRedisKeys();
    await closeRedis();
    await closeDb();
  });

  describe('GET /api/v1/zones', () => {
    it('当无筛选时应按 ID 升序返回全部区域并携带等级区间与所属地图', async () => {
      const res = await request(app).get('/api/v1/zones');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(5);
      expect(res.body.items.map((zone: { id: number }) => zone.id)).toEqual([
        12, 1519, 2257, 4812, 9767,
      ]);
      expect(res.body.items[1]).toMatchObject({
        nameZh: '艾尔文森林',
        nameEn: 'Elwynn Forest',
        parentId: 12,
        mapId: 0,
        zoneType: 'outdoor',
        continentId: 0,
        minLevel: 1,
        maxLevel: 20,
        expansion: 0,
        disabled: false,
      });
      expect(res.body.items[3]).toMatchObject({
        zoneType: 'raid',
        parentId: null,
        continentId: null,
        expansion: 2,
      });
    });

    it('当按 type / expansion / topOnly / parent 筛选时应只返回命中行', async () => {
      const raidRes = await request(app).get('/api/v1/zones?type=raid');
      expect(raidRes.body.items.map((zone: { id: number }) => zone.id)).toEqual([4812]);

      const wotlkRes = await request(app).get('/api/v1/zones?expansion=2');
      expect(wotlkRes.body.items.map((zone: { id: number }) => zone.id)).toEqual([4812]);

      const topRes = await request(app).get('/api/v1/zones?topOnly=true');
      expect(topRes.body.total).toBe(3);
      expect(topRes.body.items.map((zone: { id: number }) => zone.id)).toEqual([12, 2257, 4812]);

      const notTopRes = await request(app).get('/api/v1/zones?topOnly=false');
      expect(notTopRes.body.total).toBe(5);

      const childRes = await request(app).get('/api/v1/zones?parent=12');
      expect(childRes.body.items.map((zone: { id: number }) => zone.id)).toEqual([1519]);

      const grandChildRes = await request(app).get('/api/v1/zones?parent=1519');
      expect(grandChildRes.body.items.map((zone: { id: number }) => zone.id)).toEqual([9767]);

      const leafRes = await request(app).get('/api/v1/zones?parent=2257');
      expect(leafRes.body.total).toBe(0);
    });

    it('当按名称或数字 ID 搜索时应命中对应区域', async () => {
      const byZh = await request(app).get('/api/v1/zones').query({ q: '艾尔文' });
      expect(byZh.body.items.map((zone: { id: number }) => zone.id)).toEqual([1519]);

      const byEn = await request(app).get('/api/v1/zones').query({ q: 'Icecrown' });
      expect(byEn.body.items.map((zone: { id: number }) => zone.id)).toEqual([4812]);

      const byId = await request(app).get('/api/v1/zones').query({ q: '2257' });
      expect(byId.body.items.map((zone: { id: number }) => zone.id)).toEqual([2257]);
    });

    it('当按等级降序排序并分页时应先高后低且切页正确', async () => {
      const sorted = await request(app).get('/api/v1/zones?sort=-level');
      expect(sorted.body.items.map((zone: { id: number }) => zone.id)).toEqual([
        4812, 12, 2257, 1519, 9767,
      ]);

      const paged = await request(app).get('/api/v1/zones?page=2&pageSize=2');
      expect(paged.body.total).toBe(5);
      expect(paged.body.items.map((zone: { id: number }) => zone.id)).toEqual([2257, 4812]);
    });

    it('当筛选参数非法时应返回 400 BAD_REQUEST', async () => {
      const badType = await request(app).get('/api/v1/zones?type=abc');
      expect(badType.status).toBe(400);
      expect(badType.body.error.code).toBe('BAD_REQUEST');

      const badExpansion = await request(app).get('/api/v1/zones?expansion=5');
      expect(badExpansion.status).toBe(400);

      const badParent = await request(app).get('/api/v1/zones?parent=0');
      expect(badParent.status).toBe(400);
    });
  });

  describe('GET /api/v1/zones/:id 与 /creatures、/objects', () => {
    it('当按 ID 直达查询时应返回父区域名、地图名、子区域数与解析后的 detail', async () => {
      const res = await request(app).get('/api/v1/zones/1519');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: 1519,
        parentNameZh: '东部王国',
        parentNameEn: 'Eastern Kingdoms',
        mapNameZh: '东部王国',
        childCount: 1,
        disabled: false,
      });
      expect(res.body.detail).toMatchObject({
        areaBit: 36,
        areaLevel: 10,
        factionGroupMask: 2,
        ambienceId: 123,
        zoneMusic: 456,
        mapDirectory: 'Azeroth',
        hasMapTexture: true,
        entranceMap: null,
        disabled: null,
      });
    });

    it('当 detail_json 为空时应返回全默认值且顶级区域父名为空', async () => {
      const res = await request(app).get('/api/v1/zones/2257');

      expect(res.status).toBe(200);
      expect(res.body.parentNameZh).toBe('');
      expect(res.body.mapNameZh).toBe('');
      expect(res.body.childCount).toBe(0);
      expect(res.body.detail).toMatchObject({ areaBit: 0, areaLevel: -1, hasMapTexture: false });
    });

    it('当团队副本带入口信息时应原样透出', async () => {
      const res = await request(app).get('/api/v1/zones/4812');

      expect(res.body.detail).toMatchObject({
        areaLevel: 80,
        maxPlayers: 25,
        mapNameZh: '冰冠堡垒',
        entranceMap: 571,
        entranceX: 7878.5,
        entranceY: 2090.5,
      });
    });

    it('当查询区域生物时应含子区域刷新点、按刷新数降序并排除隐藏生物', async () => {
      const res = await request(app).get('/api/v1/zones/1519/creatures?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items[0]).toMatchObject({
        id: 700101,
        nameZh: '布莱恩·铜炉',
        spawnCount: 2,
        isBoss: false,
      });
      expect(res.body.items[1]).toMatchObject({ id: 700102, spawnCount: 1 });

      const childRes = await request(app).get('/api/v1/zones/9767/creatures');
      expect(childRes.body.total).toBe(1);
      expect(childRes.body.items[0]).toMatchObject({ id: 700102, spawnCount: 1 });

      const rootRes = await request(app).get('/api/v1/zones/12/creatures');
      expect(rootRes.body.total).toBe(2);

      const emptyRes = await request(app).get('/api/v1/zones/2257/creatures');
      expect(emptyRes.body.total).toBe(0);
      expect(emptyRes.body.items).toEqual([]);

      const paged = await request(app).get('/api/v1/zones/1519/creatures?page=1&pageSize=1');
      expect(paged.body.total).toBe(2);
      expect(paged.body.items).toHaveLength(1);
    });

    it('当查询区域物体时应按刷新数降序并排除隐藏物体', async () => {
      const res = await request(app).get('/api/v1/zones/1519/objects?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(3);
      expect(res.body.items.map((object: { id: number }) => object.id)).toEqual([1731, 1955, 4004]);
      expect(res.body.items[0]).toMatchObject({
        nameZh: '铜矿脉',
        objectType: 3,
        spawnCount: 2,
      });
      expect(res.body.items[1]).toMatchObject({ id: 1955, objectType: 19, spawnCount: 1 });
      expect(res.body.items[2]).toMatchObject({ id: 4004, objectType: 3, spawnCount: 1 });

      const childRes = await request(app).get('/api/v1/zones/9767/objects');
      expect(childRes.body.total).toBe(1);
      expect(childRes.body.items[0]).toMatchObject({ id: 1731, spawnCount: 1 });
    });

    it('当区域不存在或 ID 非法时应分别返回 404 与 400', async () => {
      const notFound = await request(app).get('/api/v1/zones/7777777');
      expect(notFound.status).toBe(404);
      expect(notFound.body.error.code).toBe('NOT_FOUND');

      const notFoundCreatures = await request(app).get('/api/v1/zones/7777777/creatures');
      expect(notFoundCreatures.status).toBe(404);

      const badId = await request(app).get('/api/v1/zones/abc');
      expect(badId.status).toBe(400);
      expect(badId.body.error.code).toBe('BAD_REQUEST');

      const badPage = await request(app).get('/api/v1/zones/1519/creatures?page=0');
      expect(badPage.status).toBe(400);
    });
  });

  describe('GET /api/v1/objects', () => {
    it('当无筛选时应排除隐藏物体并返回扁平字段', async () => {
      const res = await request(app).get('/api/v1/objects');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(3);
      expect(res.body.items.map((object: { id: number }) => object.id)).toEqual([1731, 1955, 4004]);
      expect(res.body.items[0]).toMatchObject({
        nameZh: '铜矿脉',
        nameEn: 'Copper Vein',
        objectType: 3,
        reqSkillId: 756,
        reqSkillValue: 1,
        zoneId: null,
        cuFlags: 0,
      });
    });

    it('当按 type 筛选或按名称 / ID 搜索时应只返回命中行', async () => {
      const chestRes = await request(app).get('/api/v1/objects?type=3');
      expect(chestRes.body.items.map((object: { id: number }) => object.id)).toEqual([1731, 4004]);

      const mailboxRes = await request(app).get('/api/v1/objects?type=19');
      expect(mailboxRes.body.items.map((object: { id: number }) => object.id)).toEqual([1955]);

      const byName = await request(app).get('/api/v1/objects').query({ q: '矿脉' });
      expect(byName.body.items.map((object: { id: number }) => object.id)).toEqual([1731]);

      const byId = await request(app).get('/api/v1/objects').query({ q: '1955' });
      expect(byId.body.items.map((object: { id: number }) => object.id)).toEqual([1955]);

      const sorted = await request(app).get('/api/v1/objects?sort=-id');
      expect(sorted.body.items.map((object: { id: number }) => object.id)).toEqual([
        4004, 1955, 1731,
      ]);
    });

    it('当按 ID 直达查询时应返回区域名与解析后的 detail，隐藏物体仍可直达', async () => {
      const chest = await request(app).get('/api/v1/objects/4004');

      expect(chest.status).toBe(200);
      expect(chest.body).toMatchObject({
        nameZh: '上锁的铁箱',
        objectType: 3,
        reqSkillId: 242,
        reqSkillValue: 75,
        zoneId: 1519,
        zoneNameZh: '艾尔文森林',
        zoneNameEn: 'Elwynn Forest',
      });
      expect(chest.body.detail).toMatchObject({
        lockId: 36,
        lootId: 4004,
        reqSkillNameZh: '开锁',
        castBarCaptionZh: '上锁',
        size: 1,
      });

      const vein = await request(app).get('/api/v1/objects/1731');
      expect(vein.body.zoneNameZh).toBe('');
      expect(vein.body.detail.data).toEqual([38, 1731, 0, -1, 0, 0, 0, 0, 0, 0]);

      const hidden = await request(app).get('/api/v1/objects/999903');
      expect(hidden.status).toBe(200);
      expect(hidden.body.nameZh).toBe('[PH] 测试触发器');
    });

    it('当查询物体刷新点时应附带区域名并按地图与 guid 升序', async () => {
      const res = await request(app).get('/api/v1/objects/1731/spawns?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items.map((spawn: { guid: number }) => spawn.guid)).toEqual([900001, 900002]);
      expect(res.body.items[0]).toMatchObject({
        mapId: 0,
        zoneId: 1519,
        zoneNameZh: '艾尔文森林',
        zoneNameEn: 'Elwynn Forest',
        respawnSec: 300,
      });
      expect(res.body.items[1]).toMatchObject({
        zoneId: 9767,
        zoneNameZh: '闪金镇',
        zoneNameEn: 'Goldshire',
      });

      const mailboxRes = await request(app).get('/api/v1/objects/1955/spawns');
      expect(mailboxRes.body.items[0]).toMatchObject({
        zoneNameZh: '艾尔文森林',
        respawnSec: null,
      });
    });

    it('当查询物体掉落时应只返回该 entry 的 gameobject 掉落并按掉率降序', async () => {
      const res = await request(app).get('/api/v1/objects/1731/loot?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items[0]).toMatchObject({
        itemId: 2770,
        nameZh: '铜矿石',
        dropChance: 100,
        maxCount: 2,
        quality: 1,
      });
      expect(res.body.items[1].itemId).toBe(2835);

      const chestRes = await request(app).get('/api/v1/objects/4004/loot');
      expect(chestRes.body.items[0]).toMatchObject({ itemId: 1206, nameZh: '青绿石', quality: 2 });

      const emptyRes = await request(app).get('/api/v1/objects/1955/loot');
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.total).toBe(0);
      expect(emptyRes.body.items).toEqual([]);
    });

    it('当物体不存在或参数非法时应分别返回 404 与 400', async () => {
      const notFound = await request(app).get('/api/v1/objects/7777777');
      expect(notFound.status).toBe(404);
      expect(notFound.body.error.code).toBe('NOT_FOUND');

      const lootOfMissing = await request(app).get('/api/v1/objects/7777777/loot');
      expect(lootOfMissing.status).toBe(404);

      const badId = await request(app).get('/api/v1/objects/abc');
      expect(badId.status).toBe(400);

      const badType = await request(app).get('/api/v1/objects?type=99');
      expect(badType.status).toBe(400);
    });
  });

  describe('商人：GET /npcs/:id/sells 与 /items/:id/vendors', () => {
    it('当查询 NPC 出售时应 join 物品信息并把无代价映射为全 0', async () => {
      const res = await request(app).get('/api/v1/npcs/700101/sells?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items.map((sell: { itemId: number }) => sell.itemId).sort()).toEqual([
        2770, 2835,
      ]);
      const ore = res.body.items.find((sell: { itemId: number }) => sell.itemId === 2770);
      expect(ore).toMatchObject({
        nameZh: '铜矿石',
        icon: 'inv_2770',
        quality: 1,
        itemLevel: 10,
        buyPrice: 500,
        maxCount: 0,
        incrTimeSec: 0,
        id: 0,
        honorPoints: 0,
        arenaPoints: 0,
        reqArenaRating: 0,
        reqItems: [],
      });
      const stone = res.body.items.find((sell: { itemId: number }) => sell.itemId === 2835);
      expect(stone).toMatchObject({ buyPrice: 100, maxCount: 10, incrTimeSec: 3600 });
    });

    it('当出售行带扩展代价时应映射荣誉与所需物品', async () => {
      const res = await request(app).get('/api/v1/npcs/700102/sells');

      expect(res.body.total).toBe(1);
      expect(res.body.items[0]).toMatchObject({
        itemId: 2770,
        id: 15,
        honorPoints: 12000,
        arenaPoints: 0,
        reqArenaRating: 0,
        reqItems: [{ itemId: 4306, count: 1 }],
        maxCount: 1,
        incrTimeSec: 86400,
        buyPrice: 0,
      });
    });

    it('当查询物品出售于时应只返回可见商人并附区域名与代价', async () => {
      const res = await request(app).get('/api/v1/items/2770/vendors?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(
        res.body.items.map((vendor: { creatureId: number }) => vendor.creatureId).sort(),
      ).toEqual([700101, 700102]);
      const horde = res.body.items.find(
        (vendor: { creatureId: number }) => vendor.creatureId === 700102,
      );
      expect(horde).toMatchObject({
        nameZh: '卡隆·石拳',
        subNameZh: '矿石商',
        zoneId: 1519,
        zoneNameZh: '艾尔文森林',
        zoneNameEn: 'Elwynn Forest',
        id: 15,
        honorPoints: 12000,
        reqItems: [{ itemId: 4306, count: 1 }],
        maxCount: 1,
        incrTimeSec: 86400,
        buyPrice: 0,
      });
      const alliance = res.body.items.find(
        (vendor: { creatureId: number }) => vendor.creatureId === 700101,
      );
      expect(alliance).toMatchObject({ buyPrice: 500, honorPoints: 0, reqItems: [] });

      const noneRes = await request(app).get('/api/v1/items/4638/vendors');
      expect(noneRes.body.total).toBe(0);
    });

    it('当 NPC 不存在时查询出售应返回 404', async () => {
      const res = await request(app).get('/api/v1/npcs/7777777/sells');
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('GET /api/v1/items/:id/contained-in', () => {
    it('当查询包含于时应返回 loot_type=item 的容器行', async () => {
      const res = await request(app).get('/api/v1/items/1206/contained-in?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.items[0]).toMatchObject({
        itemId: 4638,
        nameZh: '秘银箱',
        icon: 'inv_4638',
        quality: 1,
        dropChance: 35,
        minCount: 1,
        maxCount: 1,
      });

      const noneRes = await request(app).get('/api/v1/items/2770/contained-in');
      expect(noneRes.body.total).toBe(0);
    });

    it('当物品不存在时查询包含于应返回 404', async () => {
      const res = await request(app).get('/api/v1/items/7777777/contained-in');
      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/v1/search 与 Tooltip 的 zone / object 接入', () => {
    it('当按类型搜索区域 / 物体时应命中对应实体', async () => {
      const zoneRes = await request(app).get('/api/v1/search').query({ q: '艾尔文', type: 'zone' });
      expect(zoneRes.status).toBe(200);
      expect(zoneRes.body.total).toBe(1);
      expect(zoneRes.body.items[0]).toMatchObject({ entityType: 'zone', entityId: 1519 });

      const objectRes = await request(app)
        .get('/api/v1/search')
        .query({ q: '铜矿', type: 'object' });
      expect(objectRes.body.items[0]).toMatchObject({ entityType: 'object', entityId: 1731 });
    });

    it('当请求物体 Tooltip 时应返回类型 / 需求行并写入版本化 Redis 缓存', async () => {
      const res = await request(app).get('/api/v1/tooltip/object/1731');

      expect(res.status).toBe(200);
      expect(res.body.key).toBe('object:1731');
      expect(res.body.quality).toBe(-1);
      expect(res.body.url).toBe(`${env.PUBLIC_BASE_URL}/object/1731`);
      expect(res.body.lines).toEqual([
        { text: '箱子', color: '#ffffff' },
        { text: '需要采矿（1）', color: '#9d9d9d' },
      ]);

      const redis = getRedis();
      const cached = await redis.get(`${env.REDIS_KEY_PREFIX}tooltip:object:1731:test-v1`);
      expect(cached).not.toBeNull();

      const chest = await request(app).get('/api/v1/tooltip/object/4004');
      expect(chest.body.lines).toEqual([
        { text: '上锁', color: '#ffd100' },
        { text: '箱子', color: '#ffffff' },
        { text: '需要开锁（75）', color: '#9d9d9d' },
      ]);
    });

    it('当 NPC 带阵营与单侧反应时 Tooltip 应输出阵营行与绿色反应行', async () => {
      const res = await request(app).get('/api/v1/tooltip/npc/700101');

      expect(res.status).toBe(200);
      expect(res.body.lines).toContainEqual({ text: '商人', color: '#1eff00' });
      expect(res.body.lines).toContainEqual({ text: '阵营：铁炉堡', color: '#ffffff' });
      expect(res.body.lines).toContainEqual({
        text: '对联盟 友善 / 对部落 中立',
        color: '#1eff00',
      });
    });

    it('当批量查询含 object key 时应返回 quality=-1 的摘要', async () => {
      const res = await request(app).get('/api/v1/tooltip/batch?keys=object:1731,item:2770');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { key: 'object:1731', nameZh: '铜矿脉', quality: -1, icon: '' },
        { key: 'item:2770', nameZh: '铜矿石', quality: 1, icon: 'inv_2770' },
      ]);
    });

    it('当请求未同步实体类型或不存在物体的 Tooltip 时应返回 400 与 404', async () => {
      const zone = await request(app).get('/api/v1/tooltip/zone/1519');
      expect(zone.status).toBe(400);
      expect(zone.body.error.code).toBe('BAD_REQUEST');

      const missing = await request(app).get('/api/v1/tooltip/object/7777777');
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('NOT_FOUND');
    });
  });

  it('当查询 NPC 刷新点时应附带区域名', async () => {
    const res = await request(app).get('/api/v1/npcs/700101/spawns?page=1&pageSize=10');

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.items.map((spawn: { guid: number }) => spawn.guid)).toEqual([910001, 910002]);
    expect(res.body.items[0]).toMatchObject({
      zoneId: 1519,
      zoneNameZh: '艾尔文森林',
      zoneNameEn: 'Elwynn Forest',
    });
    expect(res.body.items[1].respawnSec).toBeNull();
  });
});
