import type { CreaturesTable, ItemsTable, QuestRelationsTable, QuestsTable } from '@acore-wowdb/db';
import { CU_FLAGS, QUEST_FLAGS, questDetailJsonSchema } from '@acore-wowdb/shared';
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

const ZERO_REWARDS = {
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
};

/** 覆盖项按 Schema 输入态书写（带默认值的子字段可省略），parse 后补齐为完整输出态 */
function makeDetail(overrides: Partial<z.input<typeof questDetailJsonSchema>> = {}): string {
  return JSON.stringify(
    questDetailJsonSchema.parse({
      method: 1,
      text: { zh: { objectives: '消灭$B野猪' }, en: { objectives: 'Slay $Bboars' } },
      requirements: {},
      objectives: [],
      repRewards: [],
      itemDrops: [],
      rewardItems: [],
      choiceItems: [],
      poi: [],
      rewards: ZERO_REWARDS,
      ...overrides,
    }),
  );
}

function makeQuestRow(
  id: number,
  titleZh: string,
  overrides: Partial<Insertable<QuestsTable>> = {},
): Insertable<QuestsTable> {
  return {
    id,
    title_zh: titleZh,
    title_en: `Quest ${id}`,
    zone_or_sort: 1519,
    zone_id: 12,
    quest_level: 10,
    min_level: 1,
    quest_type: 0,
    side: 3,
    quest_flags: 0,
    is_daily: false,
    is_repeatable: false,
    exclusive_group: 0,
    reward_xp: 100,
    reward_money: 0,
    cu_flags: 0,
    detail_json: makeDetail(),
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
    min_level: 5,
    max_level: 6,
    rank_type: 0,
    creature_type: 1,
    family_id: 0,
    faction_id: 7,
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

const RELATIONS: Insertable<QuestRelationsTable>[] = [
  { quest_id: 4001, relation_type: 'starter_npc', ref_id: 6781 },
  { quest_id: 4001, relation_type: 'ender_npc', ref_id: 6781 },
  { quest_id: 4001, relation_type: 'objective_npc', ref_id: 236 },
  { quest_id: 4001, relation_type: 'objective_object', ref_id: 1731 },
  { quest_id: 4001, relation_type: 'required_item', ref_id: 2770 },
  { quest_id: 4001, relation_type: 'reward_item', ref_id: 6948 },
  { quest_id: 4001, relation_type: 'reward_choice_item', ref_id: 2770 },
  { quest_id: 4001, relation_type: 'provided_item', ref_id: 8001 },
  { quest_id: 4002, relation_type: 'starter_npc', ref_id: 6781 },
  { quest_id: 4002, relation_type: 'ender_npc', ref_id: 6781 },
  { quest_id: 4002, relation_type: 'prev_quest', ref_id: 4001 },
  { quest_id: 4002, relation_type: 'next_quest', ref_id: 4003 },
  // 引导关系挂在目标任务 4002 上；引导任务 4010 自身又以 NextQuestID 指回 4002
  { quest_id: 4002, relation_type: 'breadcrumb', ref_id: 4010 },
  { quest_id: 4010, relation_type: 'next_quest', ref_id: 4002 },
  { quest_id: 4002, relation_type: 'exclusive_group', ref_id: 4005 },
  { quest_id: 4003, relation_type: 'prev_quest', ref_id: 4002 },
  // 4003 的 detail_json 没有 2770 奖励槽位：关系与 detail 不一致，不应展示为奖励
  { quest_id: 4003, relation_type: 'reward_item', ref_id: 2770 },
  { quest_id: 4004, relation_type: 'starter_npc', ref_id: 6781 },
  { quest_id: 4005, relation_type: 'starter_object', ref_id: 1955 },
  { quest_id: 4005, relation_type: 'ender_object', ref_id: 1955 },
  { quest_id: 4005, relation_type: 'objective_object', ref_id: 1731 },
  { quest_id: 4005, relation_type: 'exclusive_group', ref_id: 4002 },
];

describe('任务 REST + Tooltip 真实库与 Redis 集成测试', () => {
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
    await db.deleteFrom('wowdb_quest_relations').execute();
    await db.deleteFrom('wowdb_quests').execute();
    // 本用例重建实体表，检索行与刷新点必须一并清空：否则会留下指向已删实体的悬空行，
    // 既污染全站搜索断言，也会被 sync 集成测试的质量守卫判为外键悬空
    await db.deleteFrom('wowdb_search_index').execute();
    await db.deleteFrom('wowdb_spawns').execute();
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
          detail_json: null,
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
          detail_json: null,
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
          detail_json: null,
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_items')
      .values([
        makeItemRow(2770, '铜矿石'),
        makeItemRow(6948, '炉石', { quality: 1, icon: 'inv_misc_rune_01' }),
        makeItemRow(8001, '闪金镇告示', { quality: 0 }),
      ])
      .execute();

    await db
      .insertInto('wowdb_creatures')
      .values([
        makeCreatureRow(6781, '治安官杜汉', { sub_name_zh: '闪金镇治安官', npc_flags: 0x00000002 }),
        makeCreatureRow(236, '森林野猪', { rank_type: 0 }),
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
          detail_json: JSON.stringify({ reqSkillNameZh: '采矿', iconName: '采矿', data: [] }),
        },
        {
          id: 1955,
          name_zh: '闪金镇告示板',
          name_en: 'Goldshire Board',
          object_type: 10,
          display_id: 0,
          req_skill_id: 0,
          req_skill_value: 0,
          zone_id: 1519,
          cu_flags: 0,
          detail_json: JSON.stringify({ iconName: 'quest' }),
        },
      ])
      .execute();

    await db
      .insertInto('wowdb_quests')
      .values([
        makeQuestRow(4001, '闪金镇的请求', {
          zone_or_sort: 9767,
          quest_level: 5,
          detail_json: makeDetail({
            factionCounterpartId: 4004,
            requirements: { startItem: { id: 8001, count: 1 } },
            objectives: [
              {
                type: 'npc',
                id: 236,
                count: 3,
                textZh: '森林野猪 消灭',
                textEn: 'Forest boar slain',
              },
              { type: 'object', id: 1731, count: 1, textZh: '', textEn: '' },
              { type: 'item', id: 2770, count: 2, textZh: '', textEn: '' },
              { type: 'player', id: 0, count: 1, textZh: '', textEn: '' },
            ],
            rewardItems: [{ itemId: 6948, count: 1 }],
            choiceItems: [{ itemId: 2770, count: 2 }],
          }),
        }),
        makeQuestRow(4002, '艾尔文森林的威胁', {
          zone_or_sort: 1519,
          quest_level: 8,
          min_level: 5,
          exclusive_group: 7,
        }),
        makeQuestRow(4003, '通往暴风城', {
          zone_or_sort: -6,
          zone_id: null,
          quest_level: 10,
          min_level: 8,
          detail_json: makeDetail({ sortNameZh: '暴风城', sortNameEn: 'Stormwind City' }),
        }),
        // 隐藏的联盟日常：不进列表、不进 NPC 任务与系列，但可直达
        makeQuestRow(4004, '[联盟] 闪金镇的请求', {
          zone_or_sort: 9767,
          quest_level: 5,
          side: 1,
          quest_flags: QUEST_FLAGS.DAILY,
          is_daily: true,
          cu_flags: CU_FLAGS.EXCLUDE_FOR_LISTVIEW,
        }),
        makeQuestRow(4005, '英雄：死亡矿井', {
          zone_or_sort: 1519,
          quest_level: 80,
          min_level: 75,
          quest_type: 81,
          side: 2,
          quest_flags: QUEST_FLAGS.WEEKLY,
          is_repeatable: true,
          exclusive_group: 7,
          detail_json: makeDetail({
            typeNameZh: '地下城',
            text: { zh: { objectives: '' }, en: {} },
          }),
        }),
        makeQuestRow(4006, '闪金镇的小忙', {
          zone_or_sort: 9767,
          quest_level: 2,
        }),
        makeQuestRow(4010, '引导：前往闪金镇', {
          zone_or_sort: 1519,
          quest_level: 3,
        }),
      ])
      .execute();

    await db.insertInto('wowdb_quest_relations').values(RELATIONS).execute();

    await db
      .insertInto('wowdb_search_index')
      .values([
        {
          entity_type: 'quest',
          entity_id: 4001,
          name_zh: '闪金镇的请求',
          name_en: 'Quest 4001',
          sub_text_zh: '闪金镇',
          icon: '',
          quality: -1,
          item_level: 5,
          req_level: 1,
          cu_flags: 0,
          popularity: 85,
        },
      ])
      .execute();
  });

  afterAll(async () => {
    await clearTestRedisKeys();
    await closeRedis();
    await closeDb();
  });

  describe('GET /api/v1/quests', () => {
    it('当无筛选时应排除隐藏任务并按 ID 升序返回带区域名与奖励件数的列表', async () => {
      const res = await request(app).get('/api/v1/quests');

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(6);
      expect(res.body.items.map((quest: { id: number }) => quest.id)).toEqual([
        4001, 4002, 4003, 4005, 4006, 4010,
      ]);
      expect(res.body.items[0]).toEqual({
        id: 4001,
        titleZh: '闪金镇的请求',
        titleEn: 'Quest 4001',
        zoneOrSort: 9767,
        zoneId: 12,
        zoneNameZh: '闪金镇',
        zoneNameEn: 'Goldshire',
        sortNameZh: '',
        questLevel: 5,
        minLevel: 1,
        questType: 0,
        typeNameZh: '',
        side: 3,
        isDaily: false,
        isWeekly: false,
        isRepeatable: false,
        exclusiveGroup: 0,
        rewardXp: 100,
        rewardMoney: 0,
        rewardItemCount: 1,
        choiceItemCount: 1,
      });
    });

    it('当按区域筛选时应连同子区域任务一起返回且不含分类排序任务', async () => {
      const res = await request(app).get('/api/v1/quests').query({ zoneId: 1519 });

      expect(res.status).toBe(200);
      expect(res.body.items.map((quest: { id: number }) => quest.id)).toEqual([
        4001, 4002, 4005, 4006, 4010,
      ]);
      expect(res.body.items[1].zoneNameZh).toBe('艾尔文森林');
    });

    it('当按分类筛选时应只返回该分类并带分类名与空根区域', async () => {
      const res = await request(app).get('/api/v1/quests').query({ category: 6 });

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.items[0]).toMatchObject({
        id: 4003,
        zoneOrSort: -6,
        zoneId: null,
        sortNameZh: '暴风城',
      });
    });

    it('当按阵营 / 类型 / 等级区间 / 关键词筛选时应只返回命中行', async () => {
      const side = await request(app).get('/api/v1/quests').query({ side: 2 });
      expect(side.body.items.map((quest: { id: number }) => quest.id)).toEqual([4005]);
      expect(side.body.items[0]).toMatchObject({
        isWeekly: true,
        isRepeatable: true,
        typeNameZh: '地下城',
      });

      const type = await request(app).get('/api/v1/quests').query({ type: 81 });
      expect(type.body.items.map((quest: { id: number }) => quest.id)).toEqual([4005]);

      const range = await request(app)
        .get('/api/v1/quests')
        .query({ minQuestLevel: 10, maxQuestLevel: 10 });
      expect(range.body.items.map((quest: { id: number }) => quest.id)).toEqual([4003]);

      const byName = await request(app).get('/api/v1/quests').query({ q: '闪金镇' });
      expect(byName.body.items.map((quest: { id: number }) => quest.id)).toEqual([
        4001, 4006, 4010,
      ]);

      const byId = await request(app).get('/api/v1/quests').query({ q: '4005' });
      expect(byId.body.items.map((quest: { id: number }) => quest.id)).toEqual([4005]);
    });

    it('当按等级降序排序并分页时应先高后低且切页正确', async () => {
      const res = await request(app)
        .get('/api/v1/quests')
        .query({ sort: '-level', page: 1, pageSize: 3 });

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(6);
      expect(res.body.items.map((quest: { id: number }) => quest.id)).toEqual([4005, 4003, 4002]);

      const next = await request(app)
        .get('/api/v1/quests')
        .query({ sort: '-level', page: 2, pageSize: 3 });
      expect(next.body.items.map((quest: { id: number }) => quest.id)).toEqual([4001, 4010, 4006]);
    });

    it('当筛选参数非法或矛盾时应返回 400，未知区域应返回 404', async () => {
      const tooHigh = await request(app).get('/api/v1/quests').query({ minQuestLevel: 81 });
      expect(tooHigh.status).toBe(400);
      expect(tooHigh.body.error.code).toBe('BAD_REQUEST');

      const conflict = await request(app)
        .get('/api/v1/quests')
        .query({ category: 6, zoneId: 1519 });
      expect(conflict.status).toBe(400);

      const reversed = await request(app)
        .get('/api/v1/quests')
        .query({ minQuestLevel: 50, maxQuestLevel: 10 });
      expect(reversed.status).toBe(400);

      // zoneId 契约上限 65535：取范围内但不存在的区域
      const unknownZone = await request(app).get('/api/v1/quests').query({ zoneId: 60000 });
      expect(unknownZone.status).toBe(404);
      expect(unknownZone.body.error.code).toBe('NOT_FOUND');
    });
  });

  describe('GET /api/v1/quests/categories', () => {
    it('当存在分类排序任务时应按任务数返回分类列表', async () => {
      const res = await request(app).get('/api/v1/quests/categories');

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { id: 6, nameZh: '暴风城', nameEn: 'Stormwind City', questCount: 1 },
      ]);
    });
  });

  describe('GET /api/v1/quests/:id', () => {
    it('当按 ID 直达查询时应返回联表补齐的目标 / 奖励 / 发布者与隐藏阵营变体为空', async () => {
      const res = await request(app).get('/api/v1/quests/4001');

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(4001);
      expect(res.body.detail.text.zh.objectives).toBe('消灭$B野猪');
      expect(res.body.detail.factionCounterpartId).toBe(4004);
      expect(res.body.counterpart).toBeNull();
      expect(res.body.excluded).toBe(false);
      expect(res.body.serverDisabled).toBe(false);
      expect(res.body.objectives).toEqual([
        {
          type: 'npc',
          id: 236,
          count: 3,
          textZh: '森林野猪 消灭',
          textEn: 'Forest boar slain',
          ref: {
            entityType: 'npc',
            id: 236,
            nameZh: '森林野猪',
            nameEn: 'NPC 236',
            subNameZh: '',
            minLevel: 5,
            maxLevel: 6,
            rankType: 0,
          },
        },
        {
          type: 'object',
          id: 1731,
          count: 1,
          textZh: '',
          textEn: '',
          ref: {
            entityType: 'object',
            id: 1731,
            nameZh: '铜矿脉',
            nameEn: 'Copper Vein',
            objectType: 3,
          },
        },
        {
          type: 'item',
          id: 2770,
          count: 2,
          textZh: '',
          textEn: '',
          ref: {
            entityType: 'item',
            id: 2770,
            nameZh: '铜矿石',
            nameEn: 'Item 2770',
            quality: 1,
            icon: 'inv_2770',
          },
        },
        { type: 'player', id: 0, count: 1, textZh: '', textEn: '', ref: null },
      ]);
      expect(res.body.rewardItems).toEqual([
        {
          entityType: 'item',
          id: 6948,
          nameZh: '炉石',
          nameEn: 'Item 6948',
          quality: 1,
          icon: 'inv_misc_rune_01',
          count: 1,
        },
      ]);
      expect(res.body.choiceItems).toEqual([
        {
          entityType: 'item',
          id: 2770,
          nameZh: '铜矿石',
          nameEn: 'Item 2770',
          quality: 1,
          icon: 'inv_2770',
          count: 2,
        },
      ]);
      // provided_item（SrcItemId 给予的物品）不是发布者，只出现在 providedItem
      expect(
        res.body.providedBy.map((ref: { entityType: string; id: number }) => [
          ref.entityType,
          ref.id,
        ]),
      ).toEqual([['npc', 6781]]);
      expect(res.body.providedItem).toEqual({
        entityType: 'item',
        id: 8001,
        nameZh: '闪金镇告示',
        nameEn: 'Item 8001',
        quality: 0,
        icon: 'inv_8001',
      });
      expect(res.body.turnedInBy.map((ref: { id: number }) => ref.id)).toEqual([6781]);
      // 4002 以 PrevQuestID 指向本任务：由反向关系推出后续
      expect(res.body.series).toEqual({
        prev: [],
        next: [
          {
            id: 4002,
            titleZh: '艾尔文森林的威胁',
            titleEn: 'Quest 4002',
            questLevel: 8,
            minLevel: 5,
            side: 3,
            isDaily: false,
            isRepeatable: false,
            requirement: 'rewarded',
          },
        ],
      });
    });

    it('当任务带前置 / 后续 / 引导时应在系列中标注口径且隐藏任务不进系列', async () => {
      const res = await request(app).get('/api/v1/quests/4002');

      expect(res.status).toBe(200);
      expect(res.body.series.prev).toEqual([
        {
          id: 4010,
          titleZh: '引导：前往闪金镇',
          titleEn: 'Quest 4010',
          questLevel: 3,
          minLevel: 1,
          side: 3,
          isDaily: false,
          isRepeatable: false,
          requirement: 'breadcrumb',
        },
        {
          id: 4001,
          titleZh: '闪金镇的请求',
          titleEn: 'Quest 4001',
          questLevel: 5,
          minLevel: 1,
          side: 3,
          isDaily: false,
          isRepeatable: false,
          requirement: 'rewarded',
        },
      ]);
      expect(res.body.series.next).toEqual([
        {
          id: 4003,
          titleZh: '通往暴风城',
          titleEn: 'Quest 4003',
          questLevel: 10,
          minLevel: 8,
          side: 3,
          isDaily: false,
          isRepeatable: false,
          requirement: 'rewarded',
        },
      ]);
      expect(res.body.exclusiveGroup).toBe(7);

      // 4010 的页面：4002 是后续且为引导关系（4010.breadcrumb 由 4002 侧关系反推）
      const guide = await request(app).get('/api/v1/quests/4010');
      expect(guide.body.series.next).toEqual([
        {
          id: 4002,
          titleZh: '艾尔文森林的威胁',
          titleEn: 'Quest 4002',
          questLevel: 8,
          minLevel: 5,
          side: 3,
          isDaily: false,
          isRepeatable: false,
          requirement: 'breadcrumb',
        },
      ]);
    });

    it('当隐藏任务直达时应仍返回 200 且摘要标记日常', async () => {
      const res = await request(app).get('/api/v1/quests/4004');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: 4004, side: 1, isDaily: true });
      expect(res.body.providedBy.map((ref: { id: number }) => ref.id)).toEqual([6781]);
    });

    it('当任务不存在或 ID 非法时应分别返回 404 与 400', async () => {
      const missing = await request(app).get('/api/v1/quests/9999999');
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('NOT_FOUND');

      const invalid = await request(app).get('/api/v1/quests/abc');
      expect(invalid.status).toBe(400);
      expect(invalid.body.error.code).toBe('BAD_REQUEST');
    });
  });

  describe('GET /npcs/:id/quests 与 /objects/:id/quests', () => {
    it('当查询 NPC 任务时应返回发布 / 交付 / 目标任务且排除隐藏任务', async () => {
      const starter = await request(app).get('/api/v1/npcs/6781/quests');
      expect(starter.status).toBe(200);
      expect(starter.body.starts.map((quest: { id: number }) => quest.id)).toEqual([4001, 4002]);
      expect(starter.body.ends.map((quest: { id: number }) => quest.id)).toEqual([4001, 4002]);
      expect(starter.body.objectiveOf).toEqual([]);

      const target = await request(app).get('/api/v1/npcs/236/quests');
      expect(target.body).toEqual({
        starts: [],
        ends: [],
        objectiveOf: [
          {
            id: 4001,
            titleZh: '闪金镇的请求',
            titleEn: 'Quest 4001',
            questLevel: 5,
            minLevel: 1,
            side: 3,
            isDaily: false,
            isRepeatable: false,
          },
        ],
      });

      const missing = await request(app).get('/api/v1/npcs/9999999/quests');
      expect(missing.status).toBe(404);
    });

    it('当查询物体任务时应返回发布 / 交付 / 目标任务', async () => {
      const board = await request(app).get('/api/v1/objects/1955/quests');
      expect(board.status).toBe(200);
      expect(board.body.starts.map((quest: { id: number }) => quest.id)).toEqual([4005]);
      expect(board.body.ends.map((quest: { id: number }) => quest.id)).toEqual([4005]);

      const vein = await request(app).get('/api/v1/objects/1731/quests');
      expect(vein.body.objectiveOf.map((quest: { id: number }) => quest.id)).toEqual([4001, 4005]);

      const missing = await request(app).get('/api/v1/objects/9999999/quests');
      expect(missing.status).toBe(404);
    });
  });

  describe('GET /items/:id/quests', () => {
    it('当查询物品任务时应按开始 / 奖励 / 上交 / 提供分组并带奖励数量', async () => {
      const ore = await request(app).get('/api/v1/items/2770/quests');
      expect(ore.status).toBe(200);
      expect(ore.body.starts).toEqual([]);
      expect(ore.body.rewardedBy).toEqual([
        {
          id: 4001,
          titleZh: '闪金镇的请求',
          titleEn: 'Quest 4001',
          questLevel: 5,
          minLevel: 1,
          side: 3,
          isDaily: false,
          isRepeatable: false,
          choice: true,
          count: 2,
        },
      ]);
      expect(ore.body.requiredBy.map((quest: { id: number }) => quest.id)).toEqual([4001]);
      expect(ore.body.providedFor).toEqual([]);

      const hearth = await request(app).get('/api/v1/items/6948/quests');
      expect(hearth.body.rewardedBy).toEqual([
        {
          id: 4001,
          titleZh: '闪金镇的请求',
          titleEn: 'Quest 4001',
          questLevel: 5,
          minLevel: 1,
          side: 3,
          isDaily: false,
          isRepeatable: false,
          choice: false,
          count: 1,
        },
      ]);
      expect(hearth.body.requiredBy).toEqual([]);

      const notice = await request(app).get('/api/v1/items/8001/quests');
      expect(notice.body.providedFor.map((quest: { id: number }) => quest.id)).toEqual([4001]);

      const missing = await request(app).get('/api/v1/items/9999999/quests');
      expect(missing.status).toBe(404);
    });
  });

  describe('Tooltip 与搜索的 quest 接入', () => {
    it('当请求任务 Tooltip 时应返回等级 / 阵营 / 类型 / 周期行并写入版本化 Redis 缓存', async () => {
      const res = await request(app).get('/api/v1/tooltip/quest/4005');

      expect(res.status).toBe(200);
      expect(res.body.key).toBe('quest:4005');
      expect(res.body.entityType).toBe('quest');
      expect(res.body.quality).toBe(-1);
      expect(res.body.nameZh).toBe('英雄：死亡矿井');
      expect(res.body.url).toBe(`${env.PUBLIC_BASE_URL}/quest/4005`);
      expect(res.body.lines).toEqual([
        { text: '等级 80', color: '#ffffff' },
        { text: '需要等级 75', color: '#9d9d9d' },
        { text: '仅限部落', color: '#ffffff' },
        { text: '类型：地下城', color: '#ffffff' },
        { text: '每周任务、可重复', color: '#ffffff' },
      ]);

      const redis = getRedis();
      const cached = await redis.get(`${env.REDIS_KEY_PREFIX}tooltip:quest:4005:test-v1`);
      expect(cached).not.toBeNull();

      const plain = await request(app).get('/api/v1/tooltip/quest/4001');
      expect(plain.body.lines).toEqual([
        { text: '等级 5', color: '#ffffff' },
        { text: '消灭 野猪', color: '#ffffff' },
      ]);
    });

    it('当请求不存在任务的 Tooltip 时应返回 404', async () => {
      const res = await request(app).get('/api/v1/tooltip/quest/9999999');

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('当批量查询含 quest key 时应返回 quality=-1 的摘要且跳过不存在的 key', async () => {
      const res = await request(app)
        .get('/api/v1/tooltip/batch')
        .query({ keys: 'quest:4001,quest:9999999,item:6948' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        { key: 'quest:4001', nameZh: '闪金镇的请求', quality: -1, icon: '' },
        { key: 'item:6948', nameZh: '炉石', quality: 1, icon: 'inv_misc_rune_01' },
      ]);
    });

    it('当按任务类型搜索时应命中 search_index 的 quest 行', async () => {
      const res = await request(app).get('/api/v1/search').query({ q: '闪金', type: 'quest' });

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.items[0]).toMatchObject({ entityType: 'quest', entityId: 4001 });
    });
  });
});
