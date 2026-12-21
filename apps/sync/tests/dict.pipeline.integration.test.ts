import { Redis } from 'ioredis';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ALL_TABLES } from '@acore-wowdb/db';

import { env, pgConn } from '../src/config/env.js';
import { FileDbcSource } from '../src/extractors/dbc/dbc-source.js';
import { createWorldDb, type WorldDbClient } from '../src/extractors/world-db.js';
import { migrateWowDb } from '../src/loaders/migrate.js';
import { createWowDb, type WowDbClient } from '../src/loaders/target-db.js';
import { VERSION_KEY_SUFFIX } from '@acore-wowdb/shared';
import { runDictSync } from '../src/pipelines/dict.pipeline.js';

const silentLogger = pino({ level: 'silent' });
/** 按 ID 升序取前 N 条：成就 1,817 / 标准 7,655 被裁剪，分类 / 阵营 / 头衔 / 事件 / 货币本就不足 N 条即全量 */
const DICT_LIMIT = 600;

/** pg 对 jsonb 列返回已解析对象；兼容字符串形式统一成对象再断言 */
function asJson(value: unknown): unknown {
  return typeof value === 'string' ? JSON.parse(value) : value;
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

const DICT_OWNERS = [
  'search:item_set',
  'search:achievement',
  'search:faction',
  'search:title',
  'search:currency',
  'search:event',
  'search:skill',
];

describe('dict 管道真实库集成测试', () => {
  let worldDb: WorldDbClient;
  let wowDb: WowDbClient;
  let redis: Redis | undefined;

  beforeAll(async () => {
    if (!pgConn.database.endsWith('_test')) {
      throw new Error(
        `安全守卫拦截：集成测试仅允许操作 *_test 库，当前 WOWDB_PG_URL 指向 ${pgConn.database}`,
      );
    }
    worldDb = createWorldDb({
      host: env.ACORE_WORLD_MYSQL_HOST,
      port: env.ACORE_WORLD_MYSQL_PORT,
      user: env.ACORE_WORLD_MYSQL_USER,
      password: env.ACORE_WORLD_MYSQL_PASSWORD,
      database: env.ACORE_WORLD_MYSQL_DATABASE,
    });
    wowDb = createWowDb(pgConn);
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

  // 排在 items / npcs / quests / zones-objects-vendors / spells 之后：套装部件 / 货币物品只物化线上已有实体，
  // skill 检索行按线上 wowdb_skill_lines 逐行生成；抽样库下物品只是子集，套装 / 货币可能为空（守卫降级为告警）
  it('当执行字典同步时应组装八张字典表、保留他方共享行并原子切表', async () => {
    const migrateResult = await migrateWowDb(wowDb, { runtimeRole: 'wowdb_app' });
    expect(migrateResult.tableCount).toBe(ALL_TABLES.length);

    const before = await readSharedCounts(wowDb);
    expect(before.get('search:item') ?? 0).toBeGreaterThan(0);
    // skill 检索行按线上 wowdb_skill_lines 逐行生成，专业表由前序法术用例写入
    const liveSkillLines = await wowDb.query<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM wowdb_skill_lines',
    );
    expect(Number(liveSkillLines[0]?.cnt)).toBeGreaterThan(0);
    const [gameEvents] = await worldDb.query<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM game_event',
    );
    const sourceEvents = Number(gameEvents?.cnt ?? 0);

    const dict = await runDictSync(
      worldDb,
      wowDb,
      new FileDbcSource(env.DBC_DIR),
      {
        limit: DICT_LIMIT,
        targetEnv: 'staging',
        redisUrl: env.REDIS_URL,
        redisKeyPrefix: env.REDIS_KEY_PREFIX,
      },
      silentLogger,
    );
    expect(dict.redisPublished).toBe(redis !== undefined);
    expect(dict.gate.passed).toBe(true);
    expect(dict.syncVersion).toMatch(/^\d{8}T\d{6}Z-[0-9a-f]{7}$/);

    const [counts] = await wowDb.query<{
      item_sets: number;
      item_enchants: number;
      achievements: number;
      search_achievements: number;
      categories: number;
      root_categories: number;
      criteria: number;
      orphan_criteria: number;
      factions: number;
      search_factions: number;
      titles: number;
      search_titles: number;
      currencies: number;
      events: number;
      search_skills: number;
      skill_lines: number;
      hidden_achievements: number;
      hidden_factions: number;
      with_icon: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_item_sets) AS item_sets,
         (SELECT COUNT(*) FROM wowdb_item_enchants) AS item_enchants,
         (SELECT COUNT(*) FROM wowdb_achievements) AS achievements,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'achievement') AS search_achievements,
         (SELECT COUNT(*) FROM wowdb_achievement_categories) AS categories,
         (SELECT COUNT(*) FROM wowdb_achievement_categories WHERE parent_id IS NULL) AS root_categories,
         (SELECT COUNT(*) FROM wowdb_achievement_criteria) AS criteria,
         (SELECT COUNT(*) FROM wowdb_achievement_criteria c
           WHERE c.achievement_id NOT IN (SELECT id FROM wowdb_achievements)) AS orphan_criteria,
         (SELECT COUNT(*) FROM wowdb_factions) AS factions,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'faction') AS search_factions,
         (SELECT COUNT(*) FROM wowdb_titles) AS titles,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'title') AS search_titles,
         (SELECT COUNT(*) FROM wowdb_currencies) AS currencies,
         (SELECT COUNT(*) FROM wowdb_events) AS events,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'skill') AS search_skills,
         (SELECT COUNT(*) FROM wowdb_skill_lines) AS skill_lines,
         (SELECT COUNT(*) FROM wowdb_achievements WHERE cu_flags <> 0) AS hidden_achievements,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'faction' AND cu_flags <> 0) AS hidden_factions,
         (SELECT COUNT(*) FROM wowdb_achievements WHERE icon <> '') AS with_icon`,
    );
    expect(Number(counts?.achievements)).toBe(DICT_LIMIT);
    expect(Number(counts?.search_achievements)).toBe(DICT_LIMIT);
    // SpellItemEnchantment 整表直落（本服 2,656 行 > 抽样上限，按 ID 升序裁剪）；焦点行 1 `石化 3`：Effect 6 / 6 点
    expect(Number(counts?.item_enchants)).toBe(DICT_LIMIT);
    const [enchant] = await wowDb.query<{ name_zh: string; effects_json: unknown }>(
      'SELECT name_zh, effects_json FROM wowdb_item_enchants WHERE id = 1',
    );
    expect(enchant?.name_zh).toBe('石化 3');
    expect(asJson(enchant?.effects_json)).toEqual([
      { effect: 6, pointsMin: 6, pointsMax: 6, arg: 0 },
    ]);
    // 成就分类不随抽样裁剪；计数器成就（统计页）列表屏蔽但保留直达
    expect(Number(counts?.categories)).toBeGreaterThan(0);
    expect(Number(counts?.root_categories)).toBeGreaterThan(0);
    expect(Number(counts?.hidden_achievements)).toBeGreaterThan(0);
    expect(Number(counts?.with_icon)).toBeGreaterThan(0);
    expect(Number(counts?.criteria)).toBeGreaterThan(0);
    expect(Number(counts?.orphan_criteria)).toBe(0);
    expect(Number(counts?.factions)).toBeGreaterThan(0);
    expect(Number(counts?.search_factions)).toBe(Number(counts?.factions));
    expect(Number(counts?.titles)).toBeGreaterThan(0);
    expect(Number(counts?.search_titles)).toBe(Number(counts?.titles));
    expect(Number(counts?.events)).toBe(Math.min(DICT_LIMIT, sourceEvents));
    expect(Number(counts?.search_skills)).toBe(Number(counts?.skill_lines));
    // 无声望条的阵营（纳迦 / 玩家阵营等）在检索表列表屏蔽但保留直达
    expect(Number(counts?.hidden_factions)).toBeGreaterThan(0);
    expect(Number(counts?.hidden_factions)).toBeLessThan(Number(counts?.factions));

    // ── 焦点阵营：72 暴风城（有声望条 19、联盟；父阵营 469 若在线上则落父 ID）──
    const [stormwind] = await wowDb.query<{
      name_zh: string;
      side: number;
      category_id: number | null;
      parent_faction_id: number | null;
      detail_json: unknown;
    }>(
      'SELECT name_zh, side, category_id, parent_faction_id, detail_json FROM wowdb_factions WHERE id = 72',
    );
    expect(stormwind?.name_zh).toBe('暴风城');
    expect(Number(stormwind?.side)).toBe(1);
    expect(Number(stormwind?.category_id)).toBe(19);
    const detail = asJson(stormwind?.detail_json) as { baseRepValues: number[] };
    expect(detail.baseRepValues[0]).toBe(3100);

    // ── 共享表 carry-over：他方 entity_type 与来源归属的行数不变 ──
    const after = await readSharedCounts(wowDb);
    for (const [owner, count] of before) {
      if (DICT_OWNERS.includes(owner)) continue;
      expect(after.get(owner)).toBe(count);
    }
    expect(after.get('search:achievement')).toBe(Number(counts?.achievements));
    expect(after.get('search:faction')).toBe(Number(counts?.factions));
    expect(after.get('search:title')).toBe(Number(counts?.titles));

    // ── 同步记录与残留影子表 ──
    const [run] = await wowDb.query<{ status: string; dbc_fingerprint: string }>(
      'SELECT status, dbc_fingerprint FROM wowdb_sys_sync_runs WHERE id = $1',
      [dict.runId],
    );
    expect(run?.status).toBe('succeeded');
    expect(run?.dbc_fingerprint).toMatch(/^DT:[0-9a-f]{16},misc:[0-9a-f]{24}$/);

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
  }, 300_000);
});
