import { Redis } from 'ioredis';

import { env } from './config/env.js';
import { FileDbcSource } from './extractors/dbc/dbc-source.js';
import { createWorldDb } from './extractors/world-db.js';
import type { TargetEnv } from './loaders/sync-runs.js';
import { parseTarget, resolveRedisKeyPrefix, resolveTargetEnv } from './loaders/target.js';
import { createWowDb } from './loaders/target-db.js';
import { VERSION_KEY_SUFFIX } from './loaders/version-key.js';
import { logger } from './logger.js';
import { runItemsSync, runMigrate } from './pipelines/items.pipeline.js';
import { runNpcsSync } from './pipelines/npcs.pipeline.js';

const rawArgv = process.argv.slice(2);
const strippedArgv = rawArgv[0] === '--' ? rawArgv.slice(1) : rawArgv;
const argv = strippedArgv.filter((arg) => arg !== 'sync');
const command = argv[0] ?? 'help';

const USAGE = `wowdb-sync — 离线 ETL 同步器

用法：
  wowdb-sync migrate                                   按序应用 packages/db/migrations/*.sql（幂等）
  wowdb-sync full [--entities items,npcs] [--limit N] [--target staging|production]
                                                       全量同步：影子表 → 质量守卫 → 原子切表 → 刷新版本
  wowdb-sync verify [--target staging|production]      只读校验派生库 / sync_runs / Redis 版本一致性
  wowdb-sync help                                      显示本帮助

--entities 按给定顺序逐实体执行，各自独立影子表 / 守卫 / 切表 / sync_run / 版本键；
未重建的 entity_type 检索行由 carry-over 保留，单独跑一方不会清空另一方。

--target 显式给出时，Redis 版本键前缀固定为 wowdb:<target>:（与该环境服务端 REDIS_KEY_PREFIX 对齐）；
省略时 target 由 APP_ENV 推导、前缀取 REDIS_KEY_PREFIX（本地开发默认 wowdb:dev:）。

环境变量见 .env.example（ACORE_WORLD_MYSQL_* / WOWDB_MYSQL_* / REDIS_URL / DBC_DIR）。
`;

const SUPPORTED_ENTITIES = ['items', 'npcs'] as const;
type SyncEntity = (typeof SUPPORTED_ENTITIES)[number];

interface CliOptions {
  readonly entities: readonly SyncEntity[];
  readonly limit: number | undefined;
  readonly target: TargetEnv | undefined;
}

function parseOptions(args: readonly string[]): CliOptions {
  let entities: readonly SyncEntity[] = ['items'];
  let limit: number | undefined;
  let target: TargetEnv | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const value = args[i + 1];
    if (arg === '--entities') {
      if (!value) throw new Error('--entities 缺少取值');
      entities = value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .map((item) => {
          if (!(SUPPORTED_ENTITIES as readonly string[]).includes(item)) {
            throw new Error(
              `暂不支持的实体：${item}（当前支持 ${SUPPORTED_ENTITIES.join(' / ')}）`,
            );
          }
          return item as SyncEntity;
        });
      i++;
    } else if (arg === '--limit') {
      if (!value || !/^\d+$/.test(value) || Number(value) <= 0) {
        throw new Error('--limit 需要正整数');
      }
      limit = Number(value);
      i++;
    } else if (arg === '--target') {
      target = parseTarget(value);
      i++;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }

  return { entities, limit, target };
}

/** verify 只接受 --target，避免静默吞掉 --entities / --limit 造成「校验了别的东西」的错觉 */
function parseTargetOnly(args: readonly string[]): TargetEnv | undefined {
  let target: TargetEnv | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] !== '--target') throw new Error(`未知参数：${args[i]}`);
    target = parseTarget(args[i + 1]);
    i++;
  }
  return target;
}

const wowDbConfig = {
  host: env.WOWDB_MYSQL_HOST,
  port: env.WOWDB_MYSQL_PORT,
  user: env.WOWDB_MYSQL_USER,
  password: env.WOWDB_MYSQL_PASSWORD,
  database: env.WOWDB_MYSQL_DATABASE,
};

const worldDbConfig = {
  host: env.ACORE_WORLD_MYSQL_HOST,
  port: env.ACORE_WORLD_MYSQL_PORT,
  user: env.ACORE_WORLD_MYSQL_USER,
  password: env.ACORE_WORLD_MYSQL_PASSWORD,
  database: env.ACORE_WORLD_MYSQL_DATABASE,
};

async function cmdMigrate(): Promise<void> {
  const wowDb = createWowDb(wowDbConfig);
  try {
    await runMigrate(wowDb, logger);
  } finally {
    await wowDb.close();
  }
}

async function cmdFull(args: readonly string[]): Promise<void> {
  const options = parseOptions(args);
  const targetEnv = resolveTargetEnv(options.target, env.APP_ENV);
  const redisKeyPrefix = resolveRedisKeyPrefix(options.target, env.REDIS_KEY_PREFIX);
  const worldDb = createWorldDb(worldDbConfig);
  const wowDb = createWowDb(wowDbConfig);
  const dbcSource = new FileDbcSource(env.DBC_DIR);
  try {
    // 逐实体顺序执行：各自独立影子表 / 守卫 / 切表 / sync_run / 版本键，失败按实体隔离
    for (const entity of options.entities) {
      const syncOptions = {
        limit: options.limit,
        targetEnv,
        redisUrl: env.REDIS_URL,
        redisKeyPrefix,
      };
      const result =
        entity === 'items'
          ? await runItemsSync(worldDb, wowDb, dbcSource, syncOptions, logger)
          : await runNpcsSync(worldDb, wowDb, dbcSource, syncOptions, logger);
      console.log(
        JSON.stringify(
          {
            ok: true,
            entity,
            syncVersion: result.syncVersion,
            runId: result.runId,
            targetEnv,
            redisKeyPrefix,
            durationMs: result.durationMs,
            stats: result.stats,
          },
          null,
          2,
        ),
      );
    }
  } finally {
    await worldDb.close();
    await wowDb.close();
  }
}

interface VerifyCheck {
  name: string;
  ok: boolean;
  detail: string;
}

async function cmdVerify(args: readonly string[]): Promise<void> {
  const target = parseTargetOnly(args);
  const redisKeyPrefix = resolveRedisKeyPrefix(target, env.REDIS_KEY_PREFIX);
  const checks: VerifyCheck[] = [];
  const worldDb = createWorldDb(worldDbConfig);
  const wowDb = createWowDb(wowDbConfig);
  try {
    const [run] = await wowDb.query<{ sync_version: string; status: string; finished_at: Date }>(
      `SELECT sync_version, status, finished_at FROM wowdb_sys_sync_runs
        WHERE status = 'succeeded' ORDER BY id DESC LIMIT 1`,
    );
    checks.push({
      name: '存在 succeeded 的 sync_run',
      ok: Boolean(run),
      detail: run ? `${run.sync_version} @ ${run.finished_at.toISOString()}` : '无记录',
    });

    const residual = await wowDb.query<{ table_name: string }>(
      `SELECT TABLE_NAME AS table_name FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND (TABLE_NAME LIKE '%\\_\\_next' OR TABLE_NAME LIKE '%\\_\\_old')`,
    );
    checks.push({
      name: '无残留影子表',
      ok: residual.length === 0,
      detail: residual.length === 0 ? '无' : residual.map((row) => row.table_name).join(', '),
    });

    const [counts] = await wowDb.query<{
      items: number;
      search_items: number;
      sources: number;
      loot: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_items) AS items,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'item') AS search_items,
         (SELECT COUNT(*) FROM wowdb_item_sources) AS sources,
         (SELECT COUNT(*) FROM wowdb_loot_index) AS loot`,
    );
    checks.push({
      name: 'search_index 物品行数 == wowdb_items',
      ok: Number(counts?.items) === Number(counts?.search_items),
      detail: `items=${counts?.items} search=${counts?.search_items} sources=${counts?.sources} loot_index=${counts?.loot}`,
    });

    const [sourceCount] = await worldDb.query<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM item_template',
    );
    const sourceItems = Number(sourceCount?.cnt ?? 0);
    const ratio = sourceItems > 0 ? Number(counts?.items ?? 0) / sourceItems : 0;
    checks.push({
      name: 'wowdb_items ≥ 源库 item_template × 98%',
      ok: ratio >= 0.98,
      detail: `wowdb=${counts?.items} source=${sourceItems} ratio=${ratio.toFixed(4)}`,
    });

    const [npcCounts] = await wowDb.query<{
      creatures: number;
      search_npcs: number;
      spawns: number;
      creature_loot: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_creatures) AS creatures,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'npc') AS search_npcs,
         (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'creature') AS spawns,
         (SELECT COUNT(*) FROM wowdb_loot_index WHERE loot_type = 'creature') AS creature_loot`,
    );
    checks.push({
      name: 'search_index NPC 行数 == wowdb_creatures',
      ok: Number(npcCounts?.creatures) === Number(npcCounts?.search_npcs),
      detail: `creatures=${npcCounts?.creatures} search=${npcCounts?.search_npcs} spawns=${npcCounts?.spawns}`,
    });

    const [sourceCreatureCount] = await worldDb.query<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM creature_template',
    );
    const sourceCreatures = Number(sourceCreatureCount?.cnt ?? 0);
    const creatureRatio =
      sourceCreatures > 0 ? Number(npcCounts?.creatures ?? 0) / sourceCreatures : 0;
    checks.push({
      name: 'wowdb_creatures ≥ 源库 creature_template × 98%',
      ok: creatureRatio >= 0.98,
      detail: `wowdb=${npcCounts?.creatures} source=${sourceCreatures} ratio=${creatureRatio.toFixed(4)}`,
    });

    checks.push({
      name: 'wowdb_loot_index 存在 creature 掉落行（NPC 掉落跨实体依赖）',
      ok: Number(npcCounts?.creature_loot ?? 0) > 0,
      detail: `creature_loot=${npcCounts?.creature_loot}`,
    });

    if (env.REDIS_URL && run) {
      const redis = new Redis(env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
      try {
        await redis.connect();
        const version = await redis.get(`${redisKeyPrefix}${VERSION_KEY_SUFFIX}`);
        checks.push({
          name: 'Redis 版本键 == 最近成功的 sync_version',
          ok: version === run.sync_version,
          detail: `prefix=${redisKeyPrefix} redis=${version ?? 'nil'} db=${run.sync_version}`,
        });
      } finally {
        redis.disconnect();
      }
    }

    for (const check of checks) {
      console.log(`${check.ok ? '✔' : '✘'} ${check.name} — ${check.detail}`);
    }
    const failed = checks.filter((check) => !check.ok);
    console.log(
      JSON.stringify({
        ok: failed.length === 0,
        passed: checks.length - failed.length,
        failed: failed.length,
      }),
    );
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    await worldDb.close();
    await wowDb.close();
  }
}

async function main(): Promise<void> {
  const args = argv.slice(1);
  switch (command) {
    case 'migrate':
      await cmdMigrate();
      break;
    case 'full':
      await cmdFull(args);
      break;
    case 'verify':
      await cmdVerify(args);
      break;
    case 'help':
    case '--help':
    case '-h':
      console.log(USAGE);
      break;
    default:
      console.error(`未知子命令：${command}\n\n${USAGE}`);
      process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  logger.error({ err: error }, 'wowdb-sync 执行失败');
  process.exitCode = 1;
});
