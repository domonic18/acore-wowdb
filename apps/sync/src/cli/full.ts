import type { PreviewSource } from '../assets/preview-source.js';
import { env } from '../config/env.js';
import { FileDbcSource, type DbcSource } from '../extractors/dbc/dbc-source.js';
import { createWorldDb, type WorldDbClient } from '../extractors/world-db.js';
import type { EntitySyncResult } from '../loaders/run-entity-sync.js';
import type { TargetEnv } from '../loaders/sync-runs.js';
import { parseTarget, resolveRedisKeyPrefix, resolveTargetEnv } from '../loaders/target.js';
import { createWowDb, type WowDbClient } from '../loaders/target-db.js';
import { logger } from '../logger.js';
import { runDictSync } from '../pipelines/dict.pipeline.js';
import { SYNC_ENTITIES, type SyncEntity } from '../pipelines/entities.js';
import { runItemsSync } from '../pipelines/items.pipeline.js';
import { runModelsSync } from '../pipelines/models.pipeline.js';
import { runNpcsSync } from '../pipelines/npcs.pipeline.js';
import { runObjectsSync } from '../pipelines/objects.pipeline.js';
import { runPreviewsSync } from '../pipelines/previews.pipeline.js';
import { runQuestsSync } from '../pipelines/quests.pipeline.js';
import { runSpellsSync } from '../pipelines/spells.pipeline.js';
import { runVendorsSync } from '../pipelines/vendors.pipeline.js';
import { runZonesSync } from '../pipelines/zones.pipeline.js';
import { previewsSourceFromEnv, worldDbConfig, wowDbConfig } from './context.js';

interface CliOptions {
  readonly entities: readonly SyncEntity[];
  readonly limit: number | undefined;
  readonly target: TargetEnv | undefined;
}

function parseFullOptions(args: readonly string[]): CliOptions {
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
          if (!(SYNC_ENTITIES as readonly string[]).includes(item)) {
            throw new Error(`暂不支持的实体：${item}（当前支持 ${SYNC_ENTITIES.join(' / ')}）`);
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

/** 空库冷启动判定：物体 / 商人 / 任务 / 法术 / 字典 / 模型 / 预览都读线上物品集，而 items 排在它们之后 */
async function isItemsTableEmpty(wowDb: WowDbClient): Promise<boolean> {
  try {
    const rows = await wowDb.query<{ id: number }>('SELECT id FROM wowdb_items LIMIT 1');
    return rows.length === 0;
  } catch (error) {
    // 未 migrate 时表不存在（42P01），交给后续影子表阶段给出 migrate 提示
    if ((error as { code?: string }).code === '42P01') return false;
    throw error;
  }
}

interface FullRunContext {
  readonly worldDb: WorldDbClient;
  readonly wowDb: WowDbClient;
  readonly dbcSource: DbcSource;
  readonly syncOptions: {
    readonly targetEnv: TargetEnv;
    readonly redisUrl: string | undefined;
    readonly redisKeyPrefix: string;
    readonly limit: number | undefined;
  };
  readonly vendorOptions: {
    readonly targetEnv: TargetEnv;
    readonly redisUrl: string | undefined;
    readonly redisKeyPrefix: string;
    readonly limited: boolean;
  };
  readonly modelOptions: {
    readonly targetEnv: TargetEnv;
    readonly redisUrl: string | undefined;
    readonly redisKeyPrefix: string;
    readonly mpqDir: string;
    readonly limit: number | undefined;
  };
  readonly previewSource: () => PreviewSource;
  readonly log: typeof logger;
}

/** 实体 → 管道注册表（键集即 SUPPORTED_ENTITIES，编译期保证全覆盖） */
const ENTITY_RUNNERS: {
  readonly [E in SyncEntity]: (ctx: FullRunContext) => Promise<EntitySyncResult>;
} = {
  items: (ctx) => runItemsSync(ctx.worldDb, ctx.wowDb, ctx.dbcSource, ctx.syncOptions, ctx.log),
  npcs: (ctx) => runNpcsSync(ctx.worldDb, ctx.wowDb, ctx.dbcSource, ctx.syncOptions, ctx.log),
  zones: (ctx) => runZonesSync(ctx.worldDb, ctx.wowDb, ctx.dbcSource, ctx.syncOptions, ctx.log),
  objects: (ctx) => runObjectsSync(ctx.worldDb, ctx.wowDb, ctx.dbcSource, ctx.syncOptions, ctx.log),
  vendors: (ctx) =>
    runVendorsSync(ctx.worldDb, ctx.wowDb, ctx.dbcSource, ctx.vendorOptions, ctx.log),
  quests: (ctx) => runQuestsSync(ctx.worldDb, ctx.wowDb, ctx.dbcSource, ctx.syncOptions, ctx.log),
  spells: (ctx) => runSpellsSync(ctx.worldDb, ctx.wowDb, ctx.dbcSource, ctx.syncOptions, ctx.log),
  dict: (ctx) => runDictSync(ctx.worldDb, ctx.wowDb, ctx.dbcSource, ctx.syncOptions, ctx.log),
  models: (ctx) => runModelsSync(ctx.wowDb, ctx.dbcSource, ctx.modelOptions, ctx.log),
  previews: (ctx) => runPreviewsSync(ctx.wowDb, ctx.previewSource(), ctx.syncOptions, ctx.log),
};

export async function runFullCommand(args: readonly string[]): Promise<void> {
  const options = parseFullOptions(args);
  const targetEnv = resolveTargetEnv(options.target, env.APP_ENV);
  const redisKeyPrefix = resolveRedisKeyPrefix(options.target, env.REDIS_KEY_PREFIX);
  const worldDb = createWorldDb(worldDbConfig);
  const wowDb = createWowDb(wowDbConfig);
  const dbcSource = new FileDbcSource(env.DBC_DIR);
  try {
    // 逐实体顺序执行：各自独立影子表 / 守卫 / 切表 / sync_run / 版本键，失败按实体隔离
    const baseOptions = { targetEnv, redisUrl: env.REDIS_URL, redisKeyPrefix };
    const syncOptions = { ...baseOptions, limit: options.limit };
    // 限量冒烟时物品 / 生物只是子集，商人货架天然只剩少数行，守卫不能按源库全量比对
    const vendorOptions = { ...baseOptions, limited: options.limit !== undefined };
    const modelOptions = { ...baseOptions, mpqDir: env.MPQ_DIR, limit: options.limit };
    const context: FullRunContext = {
      worldDb,
      wowDb,
      dbcSource,
      syncOptions,
      vendorOptions,
      modelOptions,
      previewSource: previewsSourceFromEnv,
      log: logger,
    };
    if (
      options.limit === undefined &&
      options.entities.includes('items') &&
      (await isItemsTableEmpty(wowDb))
    ) {
      logger.warn('线上物品表为空（空库冷启动）：先单独同步一轮物品作种子，再按请求顺序执行');
      await runItemsSync(worldDb, wowDb, dbcSource, syncOptions, logger);
    }
    for (const entity of options.entities) {
      const result = await ENTITY_RUNNERS[entity](context);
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
