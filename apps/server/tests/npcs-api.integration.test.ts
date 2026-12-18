import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { CU_FLAGS } from '@acore-wowdb/shared';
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

function makeItemRow(id: number, nameZh: string, quality: number, icon: string) {
  return {
    id,
    name_zh: nameZh,
    name_en: '',
    description_zh: null,
    description_en: null,
    icon,
    display_id: 1,
    quality,
    item_class: 2,
    item_subclass: 7,
    inventory_type: 13,
    item_level: 277,
    required_level: 80,
    bonding: 1,
    allowable_class_mask: 0xffffffff,
    allowable_race_mask: 0xffffffff,
    item_set_id: null,
    source_mask: 0,
    armor: 0,
    dps: null,
    delay: 2600,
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
  };
}

describe('NPC REST / Tooltip API 真实库与 Redis 集成测试', () => {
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
    await db.deleteFrom('wowdb_loot_index').where('loot_type', '=', 'creature').execute();
    await db.deleteFrom('wowdb_spawns').where('entity_type', '=', 'creature').execute();
    await db.deleteFrom('wowdb_search_index').where('entity_type', '=', 'npc').execute();
    await db.deleteFrom('wowdb_creatures').execute();
    await db.deleteFrom('wowdb_items').where('id', 'in', [51998, 51999]).execute();
    await db.deleteFrom('wowdb_zones').where('id', '=', 4812).execute();

    await db
      .insertInto('wowdb_zones')
      .values({
        id: 4812,
        map_id: 631,
        parent_zone_id: null,
        name_zh: '冰冠堡垒',
        name_en: 'Icecrown Citadel',
        zone_type: 'raid',
        continent_id: null,
        min_level: 80,
        max_level: 83,
        floor_count: 1,
        expansion: 2,
        disabled: false,
        detail_json: null,
      })
      .execute();

    await db
      .insertInto('wowdb_items')
      .values([
        makeItemRow(51999, '辛达苟斯之怒', 4, 'inv_sword_129'),
        makeItemRow(51998, '冰霜巨龙之握', 3, 'inv_glove_86'),
      ])
      .execute();

    await db
      .insertInto('wowdb_creatures')
      .values([
        {
          id: 30641,
          name_zh: '辛达苟斯',
          name_en: 'Sindragosa',
          sub_name_zh: '冰霜女王',
          sub_name_en: 'The Frost Queen',
          icon: 'ability_boss_sindragosa',
          display_id: 30842,
          min_level: 80,
          max_level: 83,
          rank_type: 3,
          creature_type: 2,
          family_id: 0,
          faction_id: 14,
          side: 0,
          npc_flags: 0x00000001 | 0x00000080,
          zone_id: 4812,
          base_creature_id: null,
          difficulty_ids_json: JSON.stringify([36853]),
          is_boss: true,
          cu_flags: 0,
          detail_json: JSON.stringify({
            typeNameZh: '龙类',
            familyNameZh: '',
            unitClass: 1,
            lootId: 36497,
            healthModifier: 1250,
            factionNameZh: '无畏远征军',
            reaction: { alliance: 'friendly', horde: 'hostile' },
          }),
        },
        {
          id: 31119,
          name_zh: '冰霜座狼',
          name_en: 'Frostwolf',
          sub_name_zh: '',
          sub_name_en: '',
          icon: 'ability_hunter_pet_wolf',
          display_id: 4000,
          min_level: 75,
          max_level: 75,
          rank_type: 1,
          creature_type: 1,
          family_id: 1,
          faction_id: 16,
          side: 2,
          npc_flags: 0,
          zone_id: 67,
          base_creature_id: null,
          difficulty_ids_json: null,
          is_boss: false,
          cu_flags: 0,
          detail_json: JSON.stringify({ typeNameZh: '野兽', familyNameZh: '狼' }),
        },
        {
          id: 999902,
          name_zh: '[PH] 测试触发器',
          name_en: '[PH] Debug Trigger',
          sub_name_zh: '',
          sub_name_en: '',
          icon: '',
          display_id: null,
          min_level: 1,
          max_level: 1,
          rank_type: 0,
          creature_type: 0,
          family_id: 0,
          faction_id: 0,
          side: 0,
          npc_flags: 0,
          zone_id: null,
          base_creature_id: null,
          difficulty_ids_json: null,
          is_boss: false,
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
          entity_id: 30641,
          guid: 123456,
          map_id: 631,
          zone_id: 4812,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: 5853.2,
          world_y: 1621.4,
          world_z: 621.5,
          respawn_sec: 604800,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'creature',
          entity_id: 30641,
          guid: 123457,
          map_id: 631,
          zone_id: 4812,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: 5900.0,
          world_y: 1700.0,
          world_z: 630.0,
          respawn_sec: null,
          spawn_mask: 1,
          phase_mask: 1,
        },
        {
          entity_type: 'creature',
          entity_id: 31119,
          guid: 200001,
          map_id: 571,
          zone_id: 67,
          floor: 0,
          area_x: null,
          area_y: null,
          world_x: 100.0,
          world_y: 200.0,
          world_z: 300.0,
          respawn_sec: 300,
          spawn_mask: 1,
          phase_mask: 1,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_loot_index')
      .values([
        {
          loot_type: 'creature',
          source_id: 30641,
          item_id: 51999,
          drop_chance: 12.5,
          min_count: 1,
          max_count: 1,
          loot_mode: 1,
          difficulty_tag: '',
          is_quest_required: false,
          reference_chain: '36497',
          condition_desc: null,
        },
        {
          loot_type: 'creature',
          source_id: 30641,
          item_id: 51998,
          drop_chance: 33.3,
          min_count: 1,
          max_count: 2,
          loot_mode: 1,
          difficulty_tag: '',
          is_quest_required: true,
          reference_chain: '36497',
          condition_desc: null,
        },
        {
          loot_type: 'creature',
          source_id: 31119,
          item_id: 51999,
          drop_chance: 5,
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
          entity_type: 'npc',
          entity_id: 30641,
          name_zh: '辛达苟斯',
          name_en: 'Sindragosa',
          sub_text_zh: '冰霜女王',
          icon: 'ability_boss_sindragosa',
          quality: -1,
          item_level: 0,
          req_level: 0,
          cu_flags: 0,
          popularity: 683,
        },
        {
          entity_type: 'npc',
          entity_id: 999902,
          name_zh: '[PH] 测试触发器',
          name_en: '[PH] Debug Trigger',
          sub_text_zh: '',
          icon: '',
          quality: -1,
          item_level: 0,
          req_level: 0,
          cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
          popularity: 0,
        },
      ])
      .execute();
  });

  afterAll(async () => {
    await getDb().deleteFrom('wowdb_zones').where('id', '=', 4812).execute();
    await clearTestRedisKeys();
    await closeRedis();
    await closeDb();
  });

  describe('GET /api/v1/npcs', () => {
    it('当查询 NPC 列表时应排除触发器并按等级降序返回拍平后的类型与家族名', async () => {
      const res = await request(app).get('/api/v1/npcs');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items.map((npc: { id: number }) => npc.id)).toEqual([30641, 31119]);
      expect(res.body.items[0]).toMatchObject({
        nameZh: '辛达苟斯',
        subNameZh: '冰霜女王',
        typeNameZh: '龙类',
        isBoss: true,
        difficultyIds: [36853],
      });
    });

    it('当按 type / rank / isBoss / 等级区间筛选时应只返回命中行', async () => {
      const bossRes = await request(app).get('/api/v1/npcs?isBoss=true');
      expect(bossRes.body.total).toBe(1);
      expect(bossRes.body.items[0].id).toBe(30641);

      const wolfRes = await request(app).get('/api/v1/npcs?type=1&rank=1&family=1');
      expect(wolfRes.body.total).toBe(1);
      expect(wolfRes.body.items[0]).toMatchObject({ id: 31119, familyNameZh: '狼', side: 2 });

      const hordeRes = await request(app).get('/api/v1/npcs?side=2');
      expect(hordeRes.body.total).toBe(1);
      expect(hordeRes.body.items[0].id).toBe(31119);

      const allianceRes = await request(app).get('/api/v1/npcs?side=1');
      expect(allianceRes.body.total).toBe(0);

      // 区间语义：筛选 [74, 81] 与 [75,75] / [80,83] 均有交集；[76, 80] 则不与 75 级座狼相交
      const overlapRes = await request(app).get('/api/v1/npcs?minLevel=74&maxLevel=81');
      expect(overlapRes.body.total).toBe(2);

      const noOverlapRes = await request(app).get('/api/v1/npcs?minLevel=76&maxLevel=80');
      expect(noOverlapRes.body.total).toBe(1);
      expect(noOverlapRes.body.items[0].id).toBe(30641);

      const narrowRes = await request(app).get('/api/v1/npcs?minLevel=81&maxLevel=83');
      expect(narrowRes.body.total).toBe(1);
      expect(narrowRes.body.items[0].id).toBe(30641);
    });

    it('当按名称或数字 ID 搜索时应命中对应 NPC', async () => {
      const byName = await request(app).get('/api/v1/npcs').query({ q: '座狼' });
      expect(byName.body.total).toBe(1);
      expect(byName.body.items[0].id).toBe(31119);

      const byId = await request(app).get('/api/v1/npcs').query({ q: '30641' });
      expect(byId.body.total).toBe(1);
      expect(byId.body.items[0].id).toBe(30641);
    });

    it('当传入 minLevel > maxLevel 时应返回 400 BAD_REQUEST', async () => {
      const res = await request(app).get('/api/v1/npcs?minLevel=80&maxLevel=70');

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('GET /api/v1/npcs/:id 与 /drops、/spawns', () => {
    it('当按 ID 直达查询时应返回详情，且触发器隐藏项仍可直达访问', async () => {
      const boss = await request(app).get('/api/v1/npcs/30641');
      expect(boss.status).toBe(200);
      expect(boss.body.nameZh).toBe('辛达苟斯');
      expect(boss.body.detail.lootId).toBe(36497);
      expect(boss.body.detail.healthModifier).toBe(1250);
      expect(boss.body.detail.speedWalk).toBe(1);
      // 位置行：刷新点所属区域去重（两条刷新点都在 4812，只出一行）
      expect(boss.body.spawnZones).toEqual([
        { id: 4812, nameZh: '冰冠堡垒', nameEn: 'Icecrown Citadel' },
      ]);

      const hidden = await request(app).get('/api/v1/npcs/999902');
      expect(hidden.status).toBe(200);
      expect(hidden.body.nameZh).toBe('[PH] 测试触发器');
    });

    it('当查询 NPC 掉落时应只返回该 entry 的 creature 掉落并按掉率降序 join 物品信息', async () => {
      const res = await request(app).get('/api/v1/npcs/30641/drops?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items[0]).toMatchObject({
        itemId: 51998,
        nameZh: '冰霜巨龙之握',
        icon: 'inv_glove_86',
        quality: 3,
        itemLevel: 277,
        dropChance: 33.3,
        maxCount: 2,
        isQuestRequired: true,
        referenceChain: '36497',
      });
      expect(res.body.items[1].itemId).toBe(51999);
    });

    it('当查询 NPC 刷新点时应按地图与 guid 升序返回', async () => {
      const res = await request(app).get('/api/v1/npcs/30641/spawns?page=1&pageSize=10');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items.map((spawn: { guid: number }) => spawn.guid)).toEqual([123456, 123457]);
      expect(res.body.items[0]).toMatchObject({ mapId: 631, zoneId: 4812, respawnSec: 604800 });
      expect(res.body.items[1].respawnSec).toBeNull();
    });

    it('当 NPC 不存在或 ID 非法时应分别返回 404 与 400', async () => {
      const notFound = await request(app).get('/api/v1/npcs/7777777');
      expect(notFound.status).toBe(404);
      expect(notFound.body.error.code).toBe('NOT_FOUND');

      const badId = await request(app).get('/api/v1/npcs/abc');
      expect(badId.status).toBe(400);
      expect(badId.body.error.code).toBe('BAD_REQUEST');

      const dropsOfMissing = await request(app).get('/api/v1/npcs/7777777/drops');
      expect(dropsOfMissing.status).toBe(404);
    });
  });

  describe('GET /api/v1/search 与 Tooltip 的 npc 接入', () => {
    it('当按类型搜索 NPC 时应命中并排除触发器', async () => {
      const res = await request(app).get('/api/v1/search').query({ q: '辛达苟斯', type: 'npc' });

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.items[0]).toMatchObject({ entityType: 'npc', entityId: 30641 });
    });

    it('当请求 NPC Tooltip 时应返回着色行并写入版本化 Redis 缓存', async () => {
      const res = await request(app).get('/api/v1/tooltip/npc/30641');

      expect(res.status).toBe(200);
      expect(res.body.key).toBe('npc:30641');
      expect(res.body.quality).toBe(-1);
      expect(res.body.url).toBe(`${env.PUBLIC_BASE_URL}/npc/30641`);
      expect(res.body.lines).toContainEqual({ text: '世界首领', color: '#ff2020' });
      expect(res.body.lines).toContainEqual({ text: '类型：龙类', color: '#ffffff' });
      expect(res.body.lines).toContainEqual({ text: '阵营：无畏远征军', color: '#ffffff' });
      expect(res.body.lines).toContainEqual({
        text: '对联盟 友善 / 对部落 敌对',
        color: '#ff2020',
      });

      const redis = getRedis();
      const cached = await redis.get(`${env.REDIS_KEY_PREFIX}tooltip:npc:30641:test-v1`);
      expect(cached).not.toBeNull();
    });

    it('当批量查询含 npc key 时应返回 quality=-1 的摘要', async () => {
      const res = await request(app).get('/api/v1/tooltip/batch?keys=npc:30641,item:51999');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { key: 'npc:30641', nameZh: '辛达苟斯', quality: -1, icon: 'ability_boss_sindragosa' },
        { key: 'item:51999', nameZh: '辛达苟斯之怒', quality: 4, icon: 'inv_sword_129' },
      ]);
    });

    it('当请求未同步实体类型的 Tooltip 时应返回 404', async () => {
      const res = await request(app).get('/api/v1/tooltip/spell/133');

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('静态 SPA 托管与 API 404 隔离', () => {
    it('当存在构建目录时 /npcs 页面路由回落 index.html', async () => {
      const tmpPublic = mkdtempSync(path.join(tmpdir(), 'wowdb-spa-npc-'));
      try {
        writeFileSync(path.join(tmpPublic, 'index.html'), '<!doctype html><div id="root"></div>');
        const spaApp = createApp({ publicDir: tmpPublic });

        const pageRes = await request(spaApp).get('/npc/30641');
        expect(pageRes.status).toBe(200);
        expect(pageRes.text).toContain('<div id="root"></div>');
      } finally {
        rmSync(tmpPublic, { recursive: true, force: true });
      }
    });
  });
});
