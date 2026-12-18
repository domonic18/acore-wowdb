import { Redis } from 'ioredis';
import pino from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ALL_TABLES } from '@acore-wowdb/db';

import { env } from '../src/config/env.js';
import { FileDbcSource } from '../src/extractors/dbc/dbc-source.js';
import { createWorldDb, type WorldDbClient } from '../src/extractors/world-db.js';
import { migrateWowDb } from '../src/loaders/migrate.js';
import { createWowDb, type WowDbClient } from '../src/loaders/target-db.js';
import { VERSION_KEY_SUFFIX } from '../src/loaders/version-key.js';
import { runSpellsSync } from '../src/pipelines/spells.pipeline.js';

const silentLogger = pino({ level: 'silent' });
/** 按 Spell ID 升序取前 N 条：低 ID 覆盖职业法术与坐骑（458 棕色马驹），配方 / 雕文 / 天赋可能为空（守卫在抽样模式下降级为告警） */
const SPELL_LIMIT = 5000;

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

describe('spells 管道真实库集成测试', () => {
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

  // 排在 items / npcs / quests / zones-objects-vendors 之后：坐骑来源与配方产物只保留线上已有物品 / 生物，
  // 本用例不改写他方共享行（carry-over 核对），真实 DBC 经 FileDbcSource 读取（Spell.dbc 234 字段不适合迷你编码）
  it('当执行法术同步时应组装法术域十二张表、保留他方共享行并原子切表', async () => {
    const migrateResult = await migrateWowDb(wowDb);
    expect(migrateResult.tableCount).toBe(ALL_TABLES.length);

    const before = await readSharedCounts(wowDb);
    expect(before.get('search:item') ?? 0).toBeGreaterThan(0);
    expect(before.get('search:npc') ?? 0).toBeGreaterThan(0);

    const spells = await runSpellsSync(
      worldDb,
      wowDb,
      new FileDbcSource(env.DBC_DIR),
      {
        limit: SPELL_LIMIT,
        targetEnv: 'staging',
        redisUrl: env.REDIS_URL,
        redisKeyPrefix: env.REDIS_KEY_PREFIX,
      },
      silentLogger,
    );
    expect(spells.redisPublished).toBe(redis !== undefined);
    expect(spells.gate.passed).toBe(true);
    expect(spells.syncVersion).toMatch(/^\d{8}T\d{6}Z-[0-9a-f]{7}$/);

    const [counts] = await wowDb.query<{
      spells: number;
      search_spells: number;
      mounts: number;
      search_mounts: number;
      relations: number;
      skill_lines: number;
      talent_tabs: number;
      talents: number;
      trainers: number;
      recipes: number;
      reagents: number;
      glyphs: number;
      craft_sources: number;
      orphan_relations: number;
      dup_relations: number;
      orphan_mounts: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_spells) AS spells,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'spell') AS search_spells,
         (SELECT COUNT(*) FROM wowdb_mounts) AS mounts,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'mount') AS search_mounts,
         (SELECT COUNT(*) FROM wowdb_spell_relations) AS relations,
         (SELECT COUNT(*) FROM wowdb_skill_lines) AS skill_lines,
         (SELECT COUNT(*) FROM wowdb_talent_tabs) AS talent_tabs,
         (SELECT COUNT(*) FROM wowdb_talents) AS talents,
         (SELECT COUNT(*) FROM wowdb_trainers) AS trainers,
         (SELECT COUNT(*) FROM wowdb_recipes) AS recipes,
         (SELECT COUNT(*) FROM wowdb_recipe_reagents) AS reagents,
         (SELECT COUNT(*) FROM wowdb_glyphs) AS glyphs,
         (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'craft') AS craft_sources,
         (SELECT COUNT(*) FROM wowdb_spell_relations r
           WHERE r.spell_id NOT IN (SELECT id FROM wowdb_spells)) AS orphan_relations,
         (SELECT COUNT(*) FROM (SELECT spell_id, relation_type, ref_id FROM wowdb_spell_relations
           GROUP BY spell_id, relation_type, ref_id HAVING COUNT(*) > 1) d) AS dup_relations,
         (SELECT COUNT(*) FROM wowdb_mounts m
           WHERE m.spell_id NOT IN (SELECT id FROM wowdb_spells)) AS orphan_mounts`,
    );
    expect(Number(counts?.spells)).toBe(SPELL_LIMIT);
    expect(Number(counts?.search_spells)).toBe(SPELL_LIMIT);
    expect(Number(counts?.search_mounts)).toBe(Number(counts?.mounts));
    expect(Number(counts?.orphan_relations)).toBe(0);
    expect(Number(counts?.dup_relations)).toBe(0);
    expect(Number(counts?.orphan_mounts)).toBe(0);
    // SkillLine / TalentTab / Talent 是全量字典，不随法术抽样裁剪
    expect(Number(counts?.skill_lines)).toBeGreaterThan(0);
    expect(Number(counts?.talent_tabs)).toBeGreaterThan(0);
    expect(Number(counts?.talents)).toBeGreaterThan(0);
    // 训练师 / 配方 / 材料 / 雕文 / craft 来源只保留线上已有实体，抽样库下可为空（守卫在抽样模式降级为告警）
    expect(Number(counts?.reagents)).toBeLessThanOrEqual(Number(counts?.recipes) * 8);

    // ── 共享表 carry-over：他方 entity_type 与来源归属的行数不变 ──
    const after = await readSharedCounts(wowDb);
    for (const [owner, count] of before) {
      if (owner === 'search:spell' || owner === 'search:mount' || owner === 'source:craft') {
        continue;
      }
      expect(after.get(owner)).toBe(count);
    }
    expect(after.get('search:spell')).toBe(SPELL_LIMIT);
    expect(after.get('search:mount')).toBe(Number(counts?.mounts));

    // ── 焦点法术：133 火球术（描述变量已解析、图标非空、等级封顶 80）──
    const [fireball] = await wowDb.query<{
      name_zh: string;
      rank_zh: string;
      description_raw_zh: string | null;
      description_parsed_zh: string | null;
      icon: string;
      spell_level: number;
      cast_time_ms: number;
      range_max: number | null;
      detail_json: unknown;
    }>('SELECT * FROM wowdb_spells WHERE id = 133');
    expect(fireball?.name_zh).toBe('火球术');
    expect(fireball?.description_raw_zh).toContain('$s1');
    expect(fireball?.description_parsed_zh).not.toContain('$');
    expect(fireball?.icon).not.toBe('');
    expect(Number(fireball?.spell_level)).toBeLessThanOrEqual(80);
    expect(Number(fireball?.cast_time_ms)).toBeGreaterThan(0);
    expect(fireball?.range_max === null ? null : Number(fireball?.range_max)).toBeGreaterThan(0);
    const detail = asJson(fireball?.detail_json) as { effects: Record<string, number>[] };
    expect(Array.isArray(detail.effects)).toBe(true);
    expect(detail.effects.length).toBeGreaterThan(0);

    const [search133] = await wowDb.query<{ sub_text_zh: string; quality: number }>(
      "SELECT sub_text_zh, quality FROM wowdb_search_index WHERE entity_type = 'spell' AND entity_id = 133",
    );
    expect(search133).toMatchObject({ sub_text_zh: fireball?.rank_zh, quality: -1 });

    // ── 同步记录与残留影子表 ──
    const [run] = await wowDb.query<{ status: string; dbc_fingerprint: string }>(
      'SELECT status, dbc_fingerprint FROM wowdb_sys_sync_runs WHERE id = $1',
      [spells.runId],
    );
    expect(run?.status).toBe('succeeded');
    expect(run?.dbc_fingerprint).toMatch(/^SP:[0-9a-f]{16},misc:[0-9a-f]{24}$/);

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
