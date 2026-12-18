import { Redis } from 'ioredis';
import pino from 'pino';
import { CU_FLAGS, QUEST_EXCLUDE_FLAGS } from '@acore-wowdb/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ALL_TABLES } from '@acore-wowdb/db';

import { env } from '../src/config/env.js';
import { InMemoryDbcSource } from '../src/extractors/dbc/dbc-source.js';
import { createWorldDb, type WorldDbClient } from '../src/extractors/world-db.js';
import { migrateWowDb } from '../src/loaders/migrate.js';
import { createWowDb, type WowDbClient } from '../src/loaders/target-db.js';
import { VERSION_KEY_SUFFIX } from '../src/loaders/version-key.js';
import { runQuestsSync } from '../src/pipelines/quests.pipeline.js';
import { encodeWdbc } from './helpers/wdbc-builder.js';
import {
  factionRow,
  questFactionRewardRow,
  questInfoRow,
  questSortRow,
  questXpRow,
} from './helpers/wdbc-fixtures.js';

const silentLogger = pino({ level: 'silent' });
const QUEST_LIMIT = 3000;
const MAX_PLAYER_LEVEL = 80;
/** ref_id 指向任务的关系类型 */
const QUEST_REF_TYPES = new Set([
  'prev_quest',
  'prev_quest_neg',
  'next_quest',
  'exclusive_group',
  'breadcrumb',
  'reward_next_quest',
]);

/** pg 对 jsonb 列返回已解析对象；兼容字符串形式统一成对象再断言 */
function asJson(value: unknown): unknown {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

/**
 * 迷你任务 DBC：QuestXP 只给 2 / 60 / 80 三行，QuestFactionReward 给增益 / 损失两行，
 * QuestSort / QuestInfo / Faction 各给两行，供限量任务里的分类名、类型名与阵营名断言。
 */
function makeQuestDbcFiles(): Record<string, Buffer> {
  return {
    QuestXP: encodeWdbc([
      questXpRow(2, [0, 15, 45, 85, 130, 170, 215, 255, 340, 0]),
      questXpRow(60, [0, 955, 2380, 4750, 7150, 9550, 11900, 14300, 19100, 0]),
      questXpRow(80, [0, 2200, 5500, 11050, 16550, 22050, 27555, 33100, 44100, 0]),
    ]),
    QuestFactionReward: encodeWdbc([
      questFactionRewardRow(1, [0, 10, 25, 75, 150, 250, 350, 500, 1000, 5]),
      questFactionRewardRow(2, [0, -10, -25, -75, -150, -250, -350, -500, -1000, -5]),
    ]),
    QuestSort: encodeWdbc([questSortRow(263, '暗月马戏团'), questSortRow(344, '传说')]),
    QuestInfo: encodeWdbc([questInfoRow(1, '组队'), questInfoRow(81, '地下城')]),
    Faction: encodeWdbc([factionRow(529, '银色北伐军'), factionRow(68, '无畏远征军')]),
  };
}

interface SourceTemplateRow {
  ID: number;
  Flags: number;
  MinLevel: number;
  QuestSortID: number;
  RewardNextQuest: number;
  RequiredNpcOrGo1: number;
  RequiredNpcOrGo2: number;
  RequiredNpcOrGo3: number;
  RequiredNpcOrGo4: number;
  RequiredItemId1: number;
  RequiredItemId2: number;
  RequiredItemId3: number;
  RequiredItemId4: number;
  RequiredItemId5: number;
  RequiredItemId6: number;
  RewardItem1: number;
  RewardItem2: number;
  RewardItem3: number;
  RewardItem4: number;
  RewardChoiceItemID1: number;
  RewardChoiceItemID2: number;
  RewardChoiceItemID3: number;
  RewardChoiceItemID4: number;
  RewardChoiceItemID5: number;
  RewardChoiceItemID6: number;
  StartItem: number;
}

interface SourceAddonRow {
  ID: number;
  PrevQuestID: number;
  NextQuestID: number;
  ExclusiveGroup: number;
  BreadcrumbForQuestId: number;
}

async function readSharedCounts(wowDb: WowDbClient): Promise<Map<string, number>> {
  const search = await wowDb.query<{ owner: string; cnt: number }>(
    `SELECT CONCAT('search:', entity_type) AS owner, COUNT(*) AS cnt FROM wowdb_search_index GROUP BY entity_type`,
  );
  const sources = await wowDb.query<{ owner: string; cnt: number }>(
    `SELECT CONCAT('source:', source_type) AS owner, COUNT(*) AS cnt FROM wowdb_item_sources GROUP BY source_type`,
  );
  return new Map([...search, ...sources].map((row) => [String(row.owner), Number(row.cnt)]));
}

describe('quests 管道真实库集成测试', () => {
  let worldDb: WorldDbClient;
  let wowDb: WowDbClient;
  let redis: Redis | undefined;

  beforeAll(async () => {
    if (!env.WOWDB_PG_DATABASE.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_PG_DATABASE=${env.WOWDB_PG_DATABASE}`,
      );
    }
    worldDb = createWorldDb({
      host: env.ACORE_WORLD_MYSQL_HOST,
      port: env.ACORE_WORLD_MYSQL_PORT,
      user: env.ACORE_WORLD_MYSQL_USER,
      password: env.ACORE_WORLD_MYSQL_PASSWORD,
      database: env.ACORE_WORLD_MYSQL_DATABASE,
    });
    wowDb = createWowDb({
      host: env.WOWDB_PG_HOST,
      port: env.WOWDB_PG_PORT,
      user: env.WOWDB_PG_USER,
      password: env.WOWDB_PG_PASSWORD,
      database: env.WOWDB_PG_DATABASE,
    });
    if (env.REDIS_URL) {
      redis = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 2 });
      await redis.connect();
    }
  });

  afterAll(async () => {
    if (redis) {
      await redis.del(`${env.REDIS_KEY_PREFIX}${VERSION_KEY_SUFFIX}`);
      await redis.quit();
    }
    await worldDb.close();
    await wowDb.close();
  });

  // 文件按字母序串行执行（fileParallelism: false）：本用例依赖 items / npcs 用例留下的限量物品与生物，
  // 作为关系外键过滤与任务奖励来源「线上实体」判定的输入；区域 / 物体可能来自上一轮用例，期望值按线上状态推导。
  it('当执行任务同步时应按源库组装宽表、关系与来源，保留他方共享行并原子切表', async () => {
    const migrateResult = await migrateWowDb(wowDb);
    expect(migrateResult.tableCount).toBe(ALL_TABLES.length);

    const before = await readSharedCounts(wowDb);
    expect(before.get('search:item') ?? 0).toBeGreaterThan(0);
    expect(before.get('search:npc') ?? 0).toBeGreaterThan(0);

    // ── oracle：线上实体集合 / 区域父链，与源库限量范围内的模板、addon、接交关系 ──
    const liveCreatureIds = new Set(
      (await wowDb.query<{ id: number }>('SELECT id FROM wowdb_creatures')).map((row) =>
        Number(row.id),
      ),
    );
    const liveObjectIds = new Set(
      (await wowDb.query<{ id: number }>('SELECT id FROM wowdb_objects')).map((row) =>
        Number(row.id),
      ),
    );
    const liveItemIds = new Set(
      (await wowDb.query<{ id: number }>('SELECT id FROM wowdb_items')).map((row) =>
        Number(row.id),
      ),
    );
    const liveZones = new Map(
      (
        await wowDb.query<{ id: number; parent_zone_id: number | null }>(
          'SELECT id, parent_zone_id FROM wowdb_zones',
        )
      ).map((row) => [
        Number(row.id),
        row.parent_zone_id === null ? null : Number(row.parent_zone_id),
      ]),
    );
    const rootOf = (zoneId: number): number | null => {
      if (!liveZones.has(zoneId)) return null;
      let current = zoneId;
      const seen = new Set<number>([current]);
      while (true) {
        const parent = liveZones.get(current) ?? null;
        if (parent === null || seen.has(parent)) return current;
        seen.add(parent);
        current = parent;
      }
    };

    const [maxIdRow] = await worldDb.query<{ max_id: number }>(
      'SELECT MAX(ID) AS max_id FROM (SELECT ID FROM quest_template ORDER BY ID ASC LIMIT ?) t',
      [QUEST_LIMIT],
    );
    const maxId = Number(maxIdRow?.max_id ?? 0);
    const templates = await worldDb.query<SourceTemplateRow>(
      `SELECT ID, Flags, MinLevel, QuestSortID, RewardNextQuest,
         RequiredNpcOrGo1, RequiredNpcOrGo2, RequiredNpcOrGo3, RequiredNpcOrGo4,
         RequiredItemId1, RequiredItemId2, RequiredItemId3, RequiredItemId4, RequiredItemId5, RequiredItemId6,
         RewardItem1, RewardItem2, RewardItem3, RewardItem4,
         RewardChoiceItemID1, RewardChoiceItemID2, RewardChoiceItemID3, RewardChoiceItemID4, RewardChoiceItemID5, RewardChoiceItemID6,
         StartItem
       FROM quest_template WHERE ID <= ? ORDER BY ID ASC`,
      [maxId],
    );
    const addons = await worldDb.query<SourceAddonRow>(
      `SELECT ID, PrevQuestID, NextQuestID, ExclusiveGroup, BreadcrumbForQuestId
         FROM quest_template_addon WHERE ID <= ? ORDER BY ID ASC`,
      [maxId],
    );
    const templateIds = new Set(templates.map((row) => Number(row.ID)));

    const npcSlots = (row: SourceTemplateRow): number[] =>
      [row.RequiredNpcOrGo1, row.RequiredNpcOrGo2, row.RequiredNpcOrGo3, row.RequiredNpcOrGo4].map(
        Number,
      );
    const requiredItems = (row: SourceTemplateRow): number[] =>
      [
        row.RequiredItemId1,
        row.RequiredItemId2,
        row.RequiredItemId3,
        row.RequiredItemId4,
        row.RequiredItemId5,
        row.RequiredItemId6,
      ].map(Number);
    const rewardItems = (row: SourceTemplateRow): number[] =>
      [row.RewardItem1, row.RewardItem2, row.RewardItem3, row.RewardItem4].map(Number);
    const choiceItems = (row: SourceTemplateRow): number[] =>
      [
        row.RewardChoiceItemID1,
        row.RewardChoiceItemID2,
        row.RewardChoiceItemID3,
        row.RewardChoiceItemID4,
        row.RewardChoiceItemID5,
        row.RewardChoiceItemID6,
      ].map(Number);
    const disabledQuestRows = await worldDb.query<{ entry: number }>(
      'SELECT entry FROM disables WHERE sourceType = 1 AND entry <= ?',
      [maxId],
    );
    const disabledQuestIds = new Set(disabledQuestRows.map((row) => Number(row.entry)));
    const excluded = (row: SourceTemplateRow): boolean =>
      (Number(row.Flags) & QUEST_EXCLUDE_FLAGS) !== 0 ||
      Number(row.MinLevel) > MAX_PLAYER_LEVEL ||
      disabledQuestIds.has(Number(row.ID));
    const expectedCuFlagOf = (row: SourceTemplateRow): number =>
      (excluded(row) ? CU_FLAGS.EXCLUDE_FOR_LISTVIEW : 0) |
      (disabledQuestIds.has(Number(row.ID)) ? CU_FLAGS.SERVER_DISABLED : 0);

    const expectedRelations = new Set<string>();
    /** 与构建器同口径：quest_id 须在本轮模板内；指向任务的 ref 同样须在模板内（限量裁剪掉的后续任务不落关系） */
    const addRelation = (questId: number, type: string, refId: number): void => {
      if (!templateIds.has(questId)) return;
      if (QUEST_REF_TYPES.has(type) && !templateIds.has(refId)) return;
      expectedRelations.add(`${questId}:${type}:${refId}`);
    };
    for (const row of templates) {
      const id = Number(row.ID);
      for (const value of npcSlots(row)) {
        if (value === 0) continue;
        const type = value > 0 ? 'objective_npc' : 'objective_object';
        const refId = Math.abs(value);
        const live = value > 0 ? liveCreatureIds.has(refId) : liveObjectIds.has(refId);
        if (live) addRelation(id, type, refId);
      }
      for (const itemId of requiredItems(row)) {
        if (itemId > 0 && liveItemIds.has(itemId)) addRelation(id, 'required_item', itemId);
      }
      for (const itemId of rewardItems(row)) {
        if (itemId > 0 && liveItemIds.has(itemId)) addRelation(id, 'reward_item', itemId);
      }
      for (const itemId of choiceItems(row)) {
        if (itemId > 0 && liveItemIds.has(itemId)) addRelation(id, 'reward_choice_item', itemId);
      }
      const startItem = Number(row.StartItem);
      if (startItem > 0 && liveItemIds.has(startItem)) addRelation(id, 'provided_item', startItem);
      if (Number(row.RewardNextQuest) !== 0)
        addRelation(id, 'reward_next_quest', Number(row.RewardNextQuest));
    }
    for (const row of addons) {
      const id = Number(row.ID);
      if (Number(row.PrevQuestID) !== 0) {
        addRelation(
          id,
          Number(row.PrevQuestID) > 0 ? 'prev_quest' : 'prev_quest_neg',
          Math.abs(Number(row.PrevQuestID)),
        );
      }
      if (Number(row.NextQuestID) !== 0) addRelation(id, 'next_quest', Number(row.NextQuestID));
      if (Number(row.BreadcrumbForQuestId) !== 0) {
        addRelation(Number(row.BreadcrumbForQuestId), 'breadcrumb', id);
      }
    }
    const membersByGroup = new Map<number, number[]>();
    for (const row of addons) {
      const group = Number(row.ExclusiveGroup);
      if (group === 0 || !templateIds.has(Number(row.ID))) continue;
      const members = membersByGroup.get(group);
      if (members) members.push(Number(row.ID));
      else membersByGroup.set(group, [Number(row.ID)]);
    }
    for (const members of membersByGroup.values()) {
      for (const a of members) {
        for (const b of members) {
          if (a !== b) addRelation(a, 'exclusive_group', b);
        }
      }
    }
    for (const [table, type] of [
      ['creature_queststarter', 'starter_npc'],
      ['creature_questender', 'ender_npc'],
      ['gameobject_queststarter', 'starter_object'],
      ['gameobject_questender', 'ender_object'],
    ] as const) {
      const live = type.endsWith('npc') ? liveCreatureIds : liveObjectIds;
      const rows = await worldDb.query<{ id: number; quest: number }>(
        `SELECT id, quest FROM ${table} WHERE quest <= ? ORDER BY quest ASC, id ASC`,
        [maxId],
      );
      for (const row of rows) {
        if (live.has(Number(row.id))) addRelation(Number(row.quest), type, Number(row.id));
      }
    }
    const itemStarters = await worldDb.query<{ entry: number; startquest: number }>(
      'SELECT entry, startquest FROM item_template WHERE startquest > 0 AND startquest <= ? ORDER BY startquest ASC, entry ASC',
      [maxId],
    );
    for (const row of itemStarters) {
      if (liveItemIds.has(Number(row.entry))) {
        addRelation(Number(row.startquest), 'starter_item', Number(row.entry));
      }
    }

    const expectedSources = new Set<string>();
    const expectedZoneIds = new Map<number, number | null>();
    const expectedCuFlags = new Map<number, number>();
    for (const row of templates) {
      const id = Number(row.ID);
      const sortId = Number(row.QuestSortID);
      expectedZoneIds.set(id, sortId > 0 ? rootOf(sortId) : null);
      expectedCuFlags.set(id, expectedCuFlagOf(row));
      if (excluded(row)) continue;
      for (const itemId of [...rewardItems(row), ...choiceItems(row)]) {
        if (itemId > 0 && liveItemIds.has(itemId)) expectedSources.add(`${itemId}:${id}`);
      }
    }

    // ── 同步 ──
    const quests = await runQuestsSync(
      worldDb,
      wowDb,
      new InMemoryDbcSource(makeQuestDbcFiles()),
      {
        limit: QUEST_LIMIT,
        targetEnv: 'staging',
        redisUrl: env.REDIS_URL,
        redisKeyPrefix: env.REDIS_KEY_PREFIX,
      },
      silentLogger,
    );
    expect(quests.redisPublished).toBe(redis !== undefined);
    expect(quests.gate.passed).toBe(true);
    expect(quests.syncVersion).toMatch(/^\d{8}T\d{6}Z-[0-9a-f]{7}$/);

    // ── 行数 / 共享表 carry-over ──
    const [counts] = await wowDb.query<{
      quests: number;
      search_quest: number;
      relations: number;
      sources: number;
      orphan_relations: number;
      dup_relations: number;
      orphan_sources: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_quests) AS quests,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'quest') AS search_quest,
         (SELECT COUNT(*) FROM wowdb_quest_relations) AS relations,
         (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'quest') AS sources,
         (SELECT COUNT(*) FROM wowdb_quest_relations r
           WHERE r.quest_id NOT IN (SELECT id FROM wowdb_quests)
              OR (r.relation_type IN ('prev_quest','next_quest','prev_quest_neg','exclusive_group','breadcrumb','reward_next_quest')
                  AND r.ref_id NOT IN (SELECT id FROM wowdb_quests))
              OR (r.relation_type IN ('starter_npc','ender_npc','objective_npc')
                  AND r.ref_id NOT IN (SELECT id FROM wowdb_creatures))
              OR (r.relation_type IN ('starter_object','ender_object','objective_object')
                  AND r.ref_id NOT IN (SELECT id FROM wowdb_objects))
              OR (r.relation_type IN ('starter_item','reward_item','reward_choice_item','required_item')
                  AND r.ref_id NOT IN (SELECT id FROM wowdb_items))) AS orphan_relations,
         (SELECT COUNT(*) FROM (SELECT quest_id, relation_type, ref_id FROM wowdb_quest_relations
           GROUP BY quest_id, relation_type, ref_id HAVING COUNT(*) > 1) d) AS dup_relations,
         (SELECT COUNT(*) FROM wowdb_item_sources s
           WHERE s.source_type = 'quest' AND s.item_id NOT IN (SELECT id FROM wowdb_items)) AS orphan_sources`,
    );
    expect(Number(counts?.quests)).toBe(templates.length);
    expect(Number(counts?.search_quest)).toBe(templates.length);
    expect(Number(counts?.relations)).toBe(expectedRelations.size);
    expect(Number(counts?.sources)).toBe(expectedSources.size);
    expect(Number(counts?.orphan_relations)).toBe(0);
    expect(Number(counts?.dup_relations)).toBe(0);
    expect(Number(counts?.orphan_sources)).toBe(0);

    const actualRelations = (
      await wowDb.query<{ quest_id: number; relation_type: string; ref_id: number }>(
        'SELECT quest_id, relation_type, ref_id FROM wowdb_quest_relations',
      )
    ).map((row) => `${row.quest_id}:${row.relation_type}:${row.ref_id}`);
    expect([...actualRelations].sort()).toEqual([...expectedRelations].sort());

    const actualSources = (
      await wowDb.query<{ item_id: number; ref_id: number }>(
        "SELECT item_id, ref_id FROM wowdb_item_sources WHERE source_type = 'quest'",
      )
    ).map((row) => `${row.item_id}:${row.ref_id}`);
    expect([...actualSources].sort()).toEqual([...expectedSources].sort());

    const zoneRows = await wowDb.query<{ id: number; zone_id: number | null; cu_flags: number }>(
      'SELECT id, zone_id, cu_flags FROM wowdb_quests',
    );
    for (const row of zoneRows) {
      const id = Number(row.id);
      expect([id, row.zone_id === null ? null : Number(row.zone_id)]).toEqual([
        id,
        expectedZoneIds.get(id),
      ]);
      expect(Number(row.cu_flags)).toBe(expectedCuFlags.get(id));
    }

    const after = await readSharedCounts(wowDb);
    for (const [owner, count] of before) {
      if (owner === 'search:quest' || owner === 'source:quest') continue;
      expect(after.get(owner)).toBe(count);
    }
    expect(after.get('search:quest')).toBe(templates.length);
    expect(after.get('source:quest') ?? 0).toBe(expectedSources.size);

    // ── 焦点任务：7 剿灭狗头人（联盟、区域排序 9、2 级、XP 难度 5、固定金钱 25）──
    const [quest7] = await wowDb.query<{
      title_zh: string;
      title_en: string;
      zone_or_sort: number;
      zone_id: number | null;
      quest_level: number;
      min_level: number;
      side: number;
      reward_xp: number;
      reward_money: number;
      is_repeatable: boolean;
      detail_json: unknown;
    }>('SELECT * FROM wowdb_quests WHERE id = 7');
    expect(quest7).toMatchObject({
      title_zh: '剿灭狗头人',
      title_en: 'Kobold Camp Cleanup',
      zone_or_sort: 9,
      zone_id: rootOf(9),
      quest_level: 2,
      min_level: 1,
      side: 1,
      reward_xp: 170,
      reward_money: 25,
      is_repeatable: false,
    });
    const detail7 = asJson(quest7?.detail_json) as {
      text: { zh: Record<string, string> };
      objectives: { type: string; id: number; count: number; textZh: string }[];
      rewards: { moneyMaxLevel: number; moneyBase: number };
      repRewards: { factionId: number; factionNameZh: string; value: number; valueId: number }[];
      poi: {
        objectiveIndex: number;
        worldMapAreaId: number;
        points: { x: number; y: number; areaX: number | null; areaY: number | null }[];
      }[];
    };
    expect(detail7.text.zh.objectives).toBe('杀死8只狗头人歹徒，然后向治安官玛克布莱德复命。');
    expect(detail7.text.zh.details).toMatch(/^你的第一个任务是清剿工作/);
    expect(detail7.text.zh.offerReward).toMatch(/^干得好/);
    expect(detail7.text.zh.requestItems).toMatch(/^你的猎杀行动进展如何/);
    expect(detail7.objectives).toEqual([{ type: 'npc', id: 6, count: 8, textZh: '', textEn: '' }]);
    // 满级折算金钱：80 级玩家做 2 级任务，难度因子取下限 1 → 170 × 1 / 10 = 17 → 取整 15 → × 6
    expect(detail7.rewards).toMatchObject({ moneyBase: 25, moneyMaxLevel: 90 });
    // QuestFactionReward 增益行第 5 档；阵营 72 不在迷你 Faction.dbc → 名称为空
    expect(detail7.repRewards).toEqual([
      { factionId: 72, factionNameZh: '', value: 250, valueId: 5, override: 0 },
    ]);
    expect(detail7.poi).toHaveLength(2);
    expect(detail7.poi[0]).toMatchObject({ objectiveIndex: 0, worldMapAreaId: 30 });
    expect(detail7.poi[0]?.points).toHaveLength(10);
    expect(detail7.poi[0]?.points.slice(0, 3)).toMatchObject([
      { x: -8797, y: -259 },
      { x: -8766, y: -253 },
      { x: -8754, y: -193 },
    ]);
    expect(detail7.poi[1]).toMatchObject({ objectiveIndex: -1 });
    expect(detail7.poi[1]?.points).toMatchObject([{ x: -8903, y: -163 }]);

    const [search7] = await wowDb.query<{
      sub_text_zh: string;
      quality: number;
      popularity: number;
    }>(
      "SELECT sub_text_zh, quality, popularity FROM wowdb_search_index WHERE entity_type = 'quest' AND entity_id = 7",
    );
    expect(search7).toMatchObject({ sub_text_zh: '', quality: -1 });
    expect(Number(search7?.popularity)).toBeGreaterThan(0);

    // ── 焦点任务：2 沙普塔隆的爪子（互斥组 -2、前置 6383 / 后续 247、声望第 5 档 250）；16 为可重复任务 ──
    const [quest2] = await wowDb.query<{
      is_repeatable: boolean;
      exclusive_group: number;
      detail_json: unknown;
    }>('SELECT is_repeatable, exclusive_group, detail_json FROM wowdb_quests WHERE id = 2');
    expect(quest2).toMatchObject({ is_repeatable: false, exclusive_group: -2 });
    expect(actualRelations).toContain('2:prev_quest:6383');
    expect(actualRelations).toContain('2:next_quest:247');
    expect(
      (asJson(quest2?.detail_json) as { repRewards: { value: number }[] }).repRewards[0]?.value,
    ).toBe(250);

    const [quest16] = await wowDb.query<{ is_repeatable: number }>(
      'SELECT is_repeatable FROM wowdb_quests WHERE id = 16',
    );
    expect(quest16?.is_repeatable).toBe(true);

    // 15 调查回音山：前置 7 / RewardNextQuest 21 / 目标 257 / 接交均为 197（实体关系仅在 NPC 已在线上时成立）
    for (const [key, live] of [
      ['15:prev_quest:7', true],
      ['15:reward_next_quest:21', true],
      ['15:objective_npc:257', liveCreatureIds.has(257)],
      ['15:starter_npc:197', liveCreatureIds.has(197)],
      ['15:ender_npc:197', liveCreatureIds.has(197)],
    ] as const) {
      if (live) expect(actualRelations).toContain(key);
    }

    // 1 阵营奖励：529 走 Override 10000 / 100 = 100（名称来自迷你 Faction.dbc），87 走 Override 5000 / 100 = 50（名称为空）
    const [quest1] = await wowDb.query<{ detail_json: unknown }>(
      'SELECT detail_json FROM wowdb_quests WHERE id = 1',
    );
    expect((asJson(quest1?.detail_json) as { repRewards: unknown[] }).repRewards).toEqual([
      { factionId: 529, factionNameZh: '银色北伐军', value: 100, valueId: 4, override: 10000 },
      { factionId: 87, factionNameZh: '', value: 50, valueId: -5, override: 5000 },
    ]);

    // 26：分类排序 -263 → 根区域 null、分类名入 detail 与检索副标题
    const [quest26] = await wowDb.query<{ zone_id: number | null; detail_json: unknown }>(
      'SELECT zone_id, detail_json FROM wowdb_quests WHERE id = 26',
    );
    expect(quest26?.zone_id).toBeNull();
    expect(asJson(quest26?.detail_json)).toMatchObject({ sortNameZh: '暗月马戏团' });
    const [search26] = await wowDb.query<{ sub_text_zh: string }>(
      "SELECT sub_text_zh FROM wowdb_search_index WHERE entity_type = 'quest' AND entity_id = 26",
    );
    expect(search26?.sub_text_zh).toBe('暗月马戏团');

    // 19：QuestInfoID 1 → 类型名
    const [quest19] = await wowDb.query<{ detail_json: unknown }>(
      'SELECT detail_json FROM wowdb_quests WHERE id = 19',
    );
    expect(asJson(quest19?.detail_json)).toMatchObject({ typeNameZh: '组队' });

    // 1658：动态等级（-1 → 存 0）+ 金钱难度 5：80 级行 74000，区间取 quest_money_reward 第 5 档非零最小 / 最大
    const moneyRows = await worldDb.query<{ Money5: number }>(
      'SELECT Money5 FROM quest_money_reward ORDER BY Level ASC',
    );
    const nonZero = moneyRows.map((row) => Number(row.Money5)).filter((value) => value > 0);
    const [quest1658] = await wowDb.query<{
      quest_level: number;
      reward_money: number;
      detail_json: unknown;
    }>('SELECT quest_level, reward_money, detail_json FROM wowdb_quests WHERE id = 1658');
    expect(quest1658).toMatchObject({ quest_level: 0, reward_money: 74000 });
    expect(asJson(quest1658?.detail_json)).toMatchObject({
      levelDynamic: true,
      rewards: {
        moneyBase: 74000,
        moneyDifficulty: 5,
        moneyAtQuestLevel: 74000,
        moneyMin: Math.min(...nonZero),
        moneyMax: Math.max(...nonZero),
      },
    });

    // 1470：UNAVAILABLE（0x4000）→ 排除标记、检索权重 0、不产出物品来源
    const [quest1470] = await wowDb.query<{ cu_flags: number }>(
      'SELECT cu_flags FROM wowdb_quests WHERE id = 1470',
    );
    expect(Number(quest1470?.cu_flags)).toBe(CU_FLAGS.EXCLUDE_FOR_LISTVIEW);
    const [search1470] = await wowDb.query<{ popularity: number }>(
      "SELECT popularity FROM wowdb_search_index WHERE entity_type = 'quest' AND entity_id = 1470",
    );
    expect(Number(search1470?.popularity)).toBe(0);
    expect(actualSources.some((key) => key.endsWith(':1470'))).toBe(false);

    // 任务奖励来源：extra_json 带任务名与等级，zone_id 跟随任务根区域（取 oracle 里最小的物品 / 任务对）
    const firstSource = [...expectedSources][0];
    if (firstSource) {
      const [itemId, questId] = firstSource.split(':').map(Number) as [number, number];
      const [sourceRow] = await wowDb.query<{
        source_type: string;
        ref_type: string;
        zone_id: number | null;
        drop_chance: number | null;
        extra_json: unknown;
      }>(
        'SELECT source_type, ref_type, zone_id, drop_chance, extra_json FROM wowdb_item_sources WHERE item_id = $1 AND ref_id = $2',
        [itemId, questId],
      );
      const [questRow] = await wowDb.query<{
        title_zh: string;
        title_en: string;
        quest_level: number;
        zone_id: number | null;
      }>('SELECT title_zh, title_en, quest_level, zone_id FROM wowdb_quests WHERE id = $1', [
        questId,
      ]);
      expect(sourceRow).toMatchObject({
        source_type: 'quest',
        ref_type: 'quest',
        zone_id: questRow?.zone_id === null ? null : Number(questRow?.zone_id),
        drop_chance: null,
      });
      expect(asJson(sourceRow?.extra_json)).toEqual({
        refNameZh: questRow?.title_zh,
        refNameEn: questRow?.title_en,
        refLevel: Number(questRow?.quest_level),
      });
    }

    // 同步记录与残留影子表
    const [run] = await wowDb.query<{ status: string; dbc_fingerprint: string }>(
      'SELECT status, dbc_fingerprint FROM wowdb_sys_sync_runs WHERE id = $1',
      [quests.runId],
    );
    expect(run?.status).toBe('succeeded');
    expect(run?.dbc_fingerprint).toMatch(
      /^QX:[0-9a-f]{8},QF:[0-9a-f]{8},QS:[0-9a-f]{8},QI:[0-9a-f]{8},FC:[0-9a-f]{8}$/,
    );

    const residual = await wowDb.query<{ name: string }>(
      `SELECT tablename AS name FROM pg_tables
         WHERE schemaname = current_schema() AND tablename ~ '__(next|old)$'
       UNION ALL
       SELECT indexname AS name FROM pg_indexes
         WHERE schemaname = current_schema() AND indexname ~ '__(next|old)$'
       UNION ALL
       SELECT sequencename AS name FROM pg_sequences
         WHERE schemaname = current_schema() AND sequencename ~ '__(next|old)$'`,
    );
    expect(residual).toHaveLength(0);
  });
});
