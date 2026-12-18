import { Redis } from 'ioredis';
import { modelTexturesSchema } from '@acore-wowdb/shared';
import { z } from 'zod';

import { runAssetsUpload } from './assets/assets-pipeline.js';
import { createUploader, type Uploader } from './assets/cos-uploader.js';
import { createIconSource, type IconSource } from './assets/icon-source.js';
import { createLocalUploader } from './assets/local-uploader.js';
import { openMpqMapSource, parseWorldMapAreaRows, planMapTextures } from './assets/map-textures.js';
import { runMapsUpload } from './assets/maps-pipeline.js';
import { openMpqModelSource } from './assets/models-mpq.js';
import {
  buildModelCatalog,
  runModelsUpload,
  type ModelCatalogSourceRow,
} from './assets/models-pipeline.js';
import { openMpqIconSource } from './assets/mpq-icon-source.js';
import { createFfmpegPngTranscoder } from './assets/png-transcoder.js';
import { createPreviewSource } from './assets/preview-source.js';
import {
  buildPreviewCatalog,
  runPreviewsUpload,
  type PreviewCatalogSourceRow,
} from './assets/previews-pipeline.js';
import { createSharpWebpTranscoder } from './assets/webp-transcoder.js';
import { env, pgConn, resolveDataDir } from './config/env.js';
import { checkDbcDir, summarizeDbcCheck } from './extractors/dbc/dbc-check.js';
import { extractDbcFromClient, type DbcExtractStatus } from './extractors/dbc/dbc-extract.js';
import { FileDbcSource } from './extractors/dbc/dbc-source.js';
import { DBC_LAYOUTS, SPELL_LAYOUT, WORLD_MAP_AREA_LAYOUT } from './extractors/dbc/layouts.js';
import { createWorldDb } from './extractors/world-db.js';
import type { TargetEnv } from './loaders/sync-runs.js';
import { parseTarget, resolveRedisKeyPrefix, resolveTargetEnv } from './loaders/target.js';
import { createWowDb, type WowDbClient } from './loaders/target-db.js';
import { VERSION_KEY_SUFFIX } from './loaders/version-key.js';
import { logger } from './logger.js';
import { runDictSync } from './pipelines/dict.pipeline.js';
import { runItemsSync, runMigrate } from './pipelines/items.pipeline.js';
import { runModelsSync } from './pipelines/models.pipeline.js';
import { runNpcsSync } from './pipelines/npcs.pipeline.js';
import { runObjectsSync } from './pipelines/objects.pipeline.js';
import { runPreviewsSync } from './pipelines/previews.pipeline.js';
import { runQuestsSync } from './pipelines/quests.pipeline.js';
import { runSpellsSync } from './pipelines/spells.pipeline.js';
import { runVendorsSync } from './pipelines/vendors.pipeline.js';
import { runZonesSync } from './pipelines/zones.pipeline.js';

const rawArgv = process.argv.slice(2);
const strippedArgv = rawArgv[0] === '--' ? rawArgv.slice(1) : rawArgv;
const argv = strippedArgv.filter((arg) => arg !== 'sync');
const command = argv[0] ?? 'help';

const USAGE = `wowdb-sync — 离线 ETL 同步器

用法：
  wowdb-sync migrate                                   按序应用 packages/db/migrations/*.sql（幂等）
  wowdb-sync full [--entities items,npcs,zones,objects,vendors,quests,spells,dict,models,previews] [--limit N] [--target staging|production]
                                                       全量同步：影子表 → 质量守卫 → 原子切表 → 刷新版本
  wowdb-sync verify [--target staging|production]      只读校验派生库 / sync_runs / Redis 版本一致性
  wowdb-sync dbc list                                   列出同步器实际读取的 ${DBC_LAYOUTS.length} 个 DBC 布局（name / fieldCount / recordSize）与当前 DBC_DIR（零数据库 / 零网络）
  wowdb-sync dbc check [--dir <path>]                   逐布局校验目录内 <name>.dbc 存在且与 3.3.5.12340 布局一致；默认 DBC_DIR，有问题退出码 1
  wowdb-sync dbc extract [--client <mpqDir>] [--out <dir>] [--overwrite]
                                                       从 3.3.5a 客户端 Data 目录的 MPQ 归档提取 ${DBC_LAYOUTS.length} 个 DBC（后加载归档优先）到目录，默认 MPQ_DIR → DBC_DIR；已存在跳过，--overwrite 重写
  wowdb-sync assets upload [--concurrency 8] [--limit N] [--force]
                                                       上传图标整库到资产落盘出口（按 manifest 增量，--force 全量重传）；
                                                       图标源按 ICON_SOURCE：acore-res（acore-resouces HTTP）/ mpq（MPQ_DIR 归档 BLP → WebP）
  wowdb-sync assets maps upload [--concurrency 8] [--limit N] [--force]
                                                       读 DBC_DIR WorldMapArea / DungeonMap + MPQ_DIR 地图贴图，拼图后 ffmpeg 转 PNG 上传（按 manifest 增量）
  wowdb-sync assets models upload [--concurrency 8] [--limit N] [--force]
                                                       读派生库 wowdb_models 的键 + MPQ_DIR 归档，M2 / SKIN / BLP 上传（按 manifest 增量）
  wowdb-sync assets previews upload [--concurrency 8] [--limit N] [--force]
                                                       读派生库 wowdb_previews 的图片键 + acore-resouces 预览图，上传（按 manifest 增量）
  wowdb-sync help                                      显示本帮助

--entities 按给定顺序逐实体执行，各自独立影子表 / 守卫 / 切表 / sync_run / 版本键；
未重建的 entity_type 检索行与其他归属的共享表行由 carry-over 保留，单独跑一方不会清空另一方。
全量口径固定 npcs,zones,objects,vendors,quests,spells,items,dict,models,previews：区域等级区间读同轮生物，任务根区域读同轮区域，
法术读同轮生物与物品写 craft 来源，物体 / 商人 / 任务 / 法术写 item_sources，物品的 source_mask 由 items 管道最后叠加各来源，
字典（套装 / 成就 / 阵营 / 头衔 / 货币 / 事件）读同轮物品 / 法术 / 专业并只物化线上已有实体，因此 items 与 dict 都排在最后；
3D 模型（wowdb_models）读三个模型 DBC + 线上物品 / 生物 display 集合 + MPQ_DIR 文件索引，排在最后；
生态预览图（wowdb_previews）读 acore-resouces 的 mount / pet / npc 资源与预览图并只挂线上已有物品 / NPC / 法术，排在最后。

--target 显式给出时，Redis 版本键前缀固定为 wowdb:<target>:（与该环境服务端 REDIS_KEY_PREFIX 对齐）；
省略时 target 由 APP_ENV 推导、前缀取 REDIS_KEY_PREFIX（本地开发默认 wowdb:dev:）。

环境变量见 .env.example（ACORE_WORLD_MYSQL_* / WOWDB_PG_URL / REDIS_URL / DBC_DIR / MPQ_DIR；dbc 子命令只读本地文件、不连数据库与网络；
四条资产管线的落盘出口按 ASSETS_SINK：cos（默认，需 COS_*）/ local（LOCAL_ASSETS_DIR 目录，键 = <COS_PREFIX>/… 子路径）；
assets upload 的图标源按 ICON_SOURCE：acore-res（默认，需 ACORE_RES_*）/ mpq（需 MPQ_DIR，BLP 经 sharp 转 WebP）；
assets maps upload 另需 MPQ_DIR / DBC_DIR / FFMPEG_PATH；assets models upload 另需 MPQ_DIR + 派生库连接；
assets previews upload 另需 ACORE_RES_* + 派生库连接；进度记在落盘出口的 <COS_PREFIX>/{assets,maps,models,previews}-manifest.json）。
`;

const SUPPORTED_ENTITIES = [
  'items',
  'npcs',
  'zones',
  'objects',
  'vendors',
  'quests',
  'spells',
  'dict',
  'models',
  'previews',
] as const;
type SyncEntity = (typeof SUPPORTED_ENTITIES)[number];

interface CliOptions {
  readonly entities: readonly SyncEntity[];
  readonly limit: number | undefined;
  readonly target: TargetEnv | undefined;
}

/** 各实体管道返回值中 CLI 需要输出的公共字段 */
interface SyncResult {
  readonly syncVersion: string;
  readonly runId: number;
  readonly durationMs: number;
  readonly stats: Readonly<Record<string, unknown>>;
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

const wowDbConfig = pgConn;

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
    await runMigrate(wowDb, logger, { runtimeRole: env.WOWDB_RUNTIME_ROLE });
  } finally {
    await wowDb.close();
  }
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

async function cmdFull(args: readonly string[]): Promise<void> {
  const options = parseOptions(args);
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
    if (
      options.limit === undefined &&
      options.entities.includes('items') &&
      (await isItemsTableEmpty(wowDb))
    ) {
      logger.warn('线上物品表为空（空库冷启动）：先单独同步一轮物品作种子，再按请求顺序执行');
      await runItemsSync(worldDb, wowDb, dbcSource, syncOptions, logger);
    }
    for (const entity of options.entities) {
      let result: SyncResult;
      switch (entity) {
        case 'items':
          result = await runItemsSync(worldDb, wowDb, dbcSource, syncOptions, logger);
          break;
        case 'npcs':
          result = await runNpcsSync(worldDb, wowDb, dbcSource, syncOptions, logger);
          break;
        case 'zones':
          result = await runZonesSync(worldDb, wowDb, dbcSource, baseOptions, logger);
          break;
        case 'objects':
          result = await runObjectsSync(worldDb, wowDb, dbcSource, syncOptions, logger);
          break;
        case 'vendors':
          result = await runVendorsSync(worldDb, wowDb, dbcSource, vendorOptions, logger);
          break;
        case 'quests':
          result = await runQuestsSync(worldDb, wowDb, dbcSource, syncOptions, logger);
          break;
        case 'spells':
          result = await runSpellsSync(worldDb, wowDb, dbcSource, syncOptions, logger);
          break;
        case 'dict':
          result = await runDictSync(worldDb, wowDb, dbcSource, syncOptions, logger);
          break;
        case 'models':
          result = await runModelsSync(
            wowDb,
            dbcSource,
            { ...baseOptions, mpqDir: env.MPQ_DIR, limit: options.limit },
            logger,
          );
          break;
        case 'previews':
          result = await runPreviewsSync(wowDb, previewsSourceFromEnv(), syncOptions, logger);
          break;
      }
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

interface AssetsOptions {
  readonly concurrency: number;
  readonly force: boolean;
  readonly limit: number | undefined;
}

function parseAssetsOptions(args: readonly string[]): AssetsOptions {
  let concurrency = 8;
  let force = false;
  let limit: number | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const value = args[i + 1];
    if (arg === '--concurrency') {
      if (!value || !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 32) {
        throw new Error('--concurrency 需要 1–32 的整数');
      }
      concurrency = Number(value);
      i++;
    } else if (arg === '--limit') {
      if (!value || !/^\d+$/.test(value) || Number(value) <= 0) {
        throw new Error('--limit 需要正整数');
      }
      limit = Number(value);
      i++;
    } else if (arg === '--force') {
      force = true;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }

  return { concurrency, force, limit };
}

/** assets 子命令公共的 COS 凭据校验（仅 ASSETS_SINK=cos 时要求齐全） */
const cosEnvSchema = z.object({
  COS_SECRET_ID: z.string().min(1),
  COS_SECRET_KEY: z.string().min(1),
  COS_BUCKET: z.string().min(1),
  COS_REGION: z.string().min(1),
  COS_PREFIX: z.string().min(1),
});

/** acore-resouces 只读账号：图标源（ICON_SOURCE=acore-res）与预览图同步需要 */
const acoreResEnvSchema = z.object({
  ACORE_RES_BASE_URL: z.string().min(1),
  ACORE_RES_USERNAME: z.string().min(1),
  ACORE_RES_PASSWORD: z.string().min(1),
});

function requireAcoreResEnv(): z.infer<typeof acoreResEnvSchema> {
  const parsed = acoreResEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(
      `ACORE_RES_* 配置不全：${z.prettifyError(parsed.error)}（见 .env.example [acore-resouces]）`,
    );
  }
  return parsed.data;
}

/** 四条资产管线的落盘出口：ASSETS_SINK=local → LOCAL_ASSETS_DIR 目录；cos → COS_* 凭据必须齐全 */
function createAssetsUploader(): { readonly uploader: Uploader; readonly keyPrefix: string } {
  if (env.ASSETS_SINK === 'local') {
    return { uploader: createLocalUploader(env.LOCAL_ASSETS_DIR), keyPrefix: env.COS_PREFIX };
  }
  const parsed = cosEnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(
      `ASSETS_SINK=cos 但 COS 配置不全：${z.prettifyError(parsed.error)}（见 .env.example [COS 资产上传]，或改 ASSETS_SINK=local）`,
    );
  }
  return {
    uploader: createUploader({
      secretId: parsed.data.COS_SECRET_ID,
      secretKey: parsed.data.COS_SECRET_KEY,
      bucket: parsed.data.COS_BUCKET,
      region: parsed.data.COS_REGION,
    }),
    keyPrefix: parsed.data.COS_PREFIX,
  };
}

/** 图标源按 ICON_SOURCE 选择；MPQ 源持有归档句柄，命令结束必须 close */
async function createAssetsIconSource(): Promise<IconSource> {
  if (env.ICON_SOURCE === 'mpq') {
    return openMpqIconSource({
      mpqDir: env.MPQ_DIR,
      transcoder: createSharpWebpTranscoder(),
      log: logger,
    });
  }
  const acoreRes = requireAcoreResEnv();
  return createIconSource({
    baseUrl: acoreRes.ACORE_RES_BASE_URL,
    username: acoreRes.ACORE_RES_USERNAME,
    password: acoreRes.ACORE_RES_PASSWORD,
  });
}

function previewsSourceFromEnv() {
  const acoreRes = requireAcoreResEnv();
  return createPreviewSource({
    baseUrl: acoreRes.ACORE_RES_BASE_URL,
    username: acoreRes.ACORE_RES_USERNAME,
    password: acoreRes.ACORE_RES_PASSWORD,
  });
}

async function cmdAssets(args: readonly string[]): Promise<void> {
  if (args[0] === 'upload') {
    await cmdAssetsIcons(args.slice(1));
    return;
  }
  if (args[0] === 'maps' && args[1] === 'upload') {
    await cmdAssetsMaps(args.slice(2));
    return;
  }
  if (args[0] === 'models' && args[1] === 'upload') {
    await cmdAssetsModels(args.slice(2));
    return;
  }
  if (args[0] === 'previews' && args[1] === 'upload') {
    await cmdAssetsPreviews(args.slice(2));
    return;
  }
  throw new Error(
    `assets 只支持 upload / maps upload / models upload / previews upload 子命令（收到：${args.join(' ') || '空'}）`,
  );
}

/** 图标上传：图标源按 ICON_SOURCE（acore-res HTTP / mpq 归档），落盘按 ASSETS_SINK；不读任何数据库 */
async function cmdAssetsIcons(args: readonly string[]): Promise<void> {
  const options = parseAssetsOptions(args);
  const { uploader, keyPrefix } = createAssetsUploader();
  const source = await createAssetsIconSource();
  try {
    const summary = await runAssetsUpload({
      source,
      uploader,
      keyPrefix,
      concurrency: options.concurrency,
      force: options.force,
      limit: options.limit,
      log: logger,
    });
    console.log(
      JSON.stringify(
        {
          ok: summary.failed === 0,
          command: 'assets upload',
          iconSource: env.ICON_SOURCE,
          assetsSink: env.ASSETS_SINK,
          ...summary,
        },
        null,
        2,
      ),
    );
    if (summary.failed > 0) process.exitCode = 1;
  } finally {
    await source.close?.();
  }
}

/** 地图贴图上传：另需 DBC_DIR / MPQ_DIR / FFMPEG_PATH；贴图清单来自 WorldMapArea.dbc + MPQ listfile */
async function cmdAssetsMaps(args: readonly string[]): Promise<void> {
  const options = parseAssetsOptions(args);
  const { uploader, keyPrefix } = createAssetsUploader();

  const wmaDbc = await new FileDbcSource(env.DBC_DIR).open(WORLD_MAP_AREA_LAYOUT);
  const areaRows = parseWorldMapAreaRows(wmaDbc);

  const mapSource = await openMpqMapSource(env.MPQ_DIR);
  try {
    const entries = planMapTextures(areaRows, mapSource.worldMapFiles);
    const summary = await runMapsUpload({
      entries,
      source: mapSource,
      transcoder: createFfmpegPngTranscoder(env.FFMPEG_PATH),
      uploader,
      keyPrefix,
      concurrency: options.concurrency,
      force: options.force,
      limit: options.limit,
      log: logger,
    });
    console.log(
      JSON.stringify(
        {
          ok: summary.failed === 0,
          command: 'assets maps upload',
          assetsSink: env.ASSETS_SINK,
          ...summary,
        },
        null,
        2,
      ),
    );
    if (summary.failed > 0) process.exitCode = 1;
  } finally {
    await mapSource.close();
  }
}

/** 模型上传：另需 MPQ_DIR 与派生库连接；待传键集合来自派生库 wowdb_models（不读 DBC） */
async function cmdAssetsModels(args: readonly string[]): Promise<void> {
  const options = parseAssetsOptions(args);
  const { uploader, keyPrefix } = createAssetsUploader();

  const wowDb = createWowDb(wowDbConfig);
  let rows: ModelCatalogSourceRow[];
  try {
    const raw = await wowDb.query<{
      m2_key: string;
      skin_key: string;
      textures_json: unknown;
    }>('SELECT m2_key, skin_key, textures_json FROM wowdb_models');
    rows = raw.map((row) => {
      const json: unknown =
        typeof row.textures_json === 'string' ? JSON.parse(row.textures_json) : row.textures_json;
      return {
        m2Key: row.m2_key,
        skinKey: row.skin_key,
        textures: modelTexturesSchema.parse(json),
      };
    });
  } finally {
    await wowDb.close();
  }
  const catalog = buildModelCatalog(rows);

  const modelSource = await openMpqModelSource(env.MPQ_DIR);
  try {
    const summary = await runModelsUpload({
      catalog,
      source: modelSource,
      uploader,
      keyPrefix,
      concurrency: options.concurrency,
      force: options.force,
      limit: options.limit,
      log: logger,
    });
    console.log(
      JSON.stringify(
        {
          ok: summary.failed === 0,
          command: 'assets models upload',
          assetsSink: env.ASSETS_SINK,
          ...summary,
        },
        null,
        2,
      ),
    );
    if (summary.failed > 0) process.exitCode = 1;
  } finally {
    await modelSource.close();
  }
}

/** 预览图上传：另需派生库连接与 ACORE_RES_*（预览图只有 acore-resouces 一个源）；待传清单来自派生库 wowdb_previews */
async function cmdAssetsPreviews(args: readonly string[]): Promise<void> {
  const options = parseAssetsOptions(args);
  const { uploader, keyPrefix } = createAssetsUploader();

  const wowDb = createWowDb(wowDbConfig);
  let rows: PreviewCatalogSourceRow[];
  try {
    const raw = await wowDb.query<{
      image_key: string;
      source_path: string;
      media_type: string;
    }>('SELECT image_key, source_path, media_type FROM wowdb_previews');
    rows = raw.map((row) => ({
      imageKey: row.image_key,
      sourcePath: row.source_path,
      mediaType: row.media_type,
    }));
  } finally {
    await wowDb.close();
  }
  const catalog = buildPreviewCatalog(rows);

  const previewSource = previewsSourceFromEnv();
  await previewSource.login();

  const summary = await runPreviewsUpload({
    catalog,
    source: previewSource,
    uploader,
    keyPrefix,
    concurrency: options.concurrency,
    force: options.force,
    limit: options.limit,
    log: logger,
  });
  console.log(
    JSON.stringify(
      {
        ok: summary.failed === 0,
        command: 'assets previews upload',
        assetsSink: env.ASSETS_SINK,
        ...summary,
      },
      null,
      2,
    ),
  );
  if (summary.failed > 0) process.exitCode = 1;
}

interface VerifyCheck {
  name: string;
  ok: boolean;
  detail: string;
}

/** `dbc` 子命令的参数：`--overwrite` 开关 + 若干取值参数（`--dir` / `--client` / `--out`） */
function parseDbcOptions(
  args: readonly string[],
  valueFlags: readonly string[],
): { readonly values: Record<string, string>; readonly overwrite: boolean } {
  const values: Record<string, string> = {};
  let overwrite = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const value = args[i + 1];
    if (arg === '--overwrite') {
      overwrite = true;
    } else if (arg !== undefined && valueFlags.includes(arg)) {
      if (!value || value.startsWith('--')) throw new Error(`${arg} 缺少取值`);
      values[arg.slice(2)] = value;
      i++;
    } else {
      throw new Error(`未知参数：${arg}`);
    }
  }
  return { values, overwrite };
}

const DBC_STATUS_SYMBOL: Readonly<
  Record<DbcExtractStatus | 'ok' | 'invalid' | 'mismatch', string>
> = {
  ok: '✔',
  extracted: '✔',
  skipped: '→',
  missing: '✘',
  invalid: '✘',
  mismatch: '✘',
  unsupported: '✘',
};

/** `dbc list / check / extract`：零数据库、零网络，只读 DBC_DIR / MPQ_DIR（可被参数覆盖） */
async function cmdDbc(args: readonly string[]): Promise<void> {
  const sub = args[0];
  if (sub === 'list') {
    parseDbcOptions(args.slice(1), []);
    console.log(
      `DBC_DIR=${env.DBC_DIR}（客户端 3.3.5.12340，locstring 按本服展开版逐 locale 字段声明）\n`,
    );
    console.log(`${'name'.padEnd(30)}${'fieldCount'.padStart(10)}${'recordSize'.padStart(12)}`);
    for (const layout of DBC_LAYOUTS) {
      console.log(
        `${layout.name.padEnd(30)}${String(layout.fieldCount).padStart(10)}${String(layout.recordSize).padStart(12)}`,
      );
    }
    return;
  }
  if (sub === 'check') {
    const { values } = parseDbcOptions(args.slice(1), ['--dir']);
    const dir = resolveDataDir(values.dir ?? env.DBC_DIR);
    const reports = await checkDbcDir(dir);
    for (const report of reports) {
      const detail =
        report.status === 'ok'
          ? `records=${report.recordCount} fp=${report.fingerprint}`
          : report.detail;
      console.log(
        `${DBC_STATUS_SYMBOL[report.status]} ${report.name.padEnd(28)}${report.status.padEnd(12)}${detail}`,
      );
    }
    const summary = summarizeDbcCheck(dir, reports);
    console.log(
      JSON.stringify(
        { ok: summary.passed === summary.total, command: 'dbc check', ...summary },
        null,
        2,
      ),
    );
    if (summary.passed !== summary.total) process.exitCode = 1;
    return;
  }
  if (sub === 'extract') {
    const { values, overwrite } = parseDbcOptions(args.slice(1), ['--client', '--out']);
    const mpqDir = resolveDataDir(values.client ?? env.MPQ_DIR);
    const outDir = resolveDataDir(values.out ?? env.DBC_DIR);
    const result = await extractDbcFromClient({
      mpqDir,
      outDir,
      overwrite,
      log: (message) => logger.info(message),
    });
    for (const entry of result.entries) {
      console.log(
        `${DBC_STATUS_SYMBOL[entry.status]} ${entry.name.padEnd(28)}${entry.status.padEnd(12)}${entry.detail}`,
      );
    }
    console.log(
      JSON.stringify(
        {
          ok: result.missing + result.unsupported === 0,
          command: 'dbc extract',
          mpqDir,
          outDir,
          archives: result.archives.length,
          listfileAvailable: result.listfileAvailable,
          extracted: result.extracted,
          skipped: result.skipped,
          missing: result.missing,
          unsupported: result.unsupported,
        },
        null,
        2,
      ),
    );
    if (!result.listfileAvailable) {
      logger.warn(
        '所有归档的 (listfile) 都不可读，读不出的文件一律按 missing 计，无法区分加密 / 压缩不支持',
      );
    }
    if (result.missing + result.unsupported > 0) process.exitCode = 1;
    return;
  }
  throw new Error(`dbc 只支持 list / check / extract 子命令（收到：${args.join(' ') || '空'}）`);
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

    // 切表事务会把 LIKE 复制出的 __next 默认索引名 / identity 序列名改回原名，这里确认没漏
    const residual = await wowDb.query<{ name: string }>(
      `SELECT tablename AS name FROM pg_tables
         WHERE schemaname = current_schema() AND tablename ~ '__(next|old)$'
       UNION ALL
       SELECT indexname AS name FROM pg_indexes
         WHERE schemaname = current_schema() AND indexname ~ '__next'
       UNION ALL
       SELECT sequencename AS name FROM pg_sequences
         WHERE schemaname = current_schema() AND sequencename ~ '__next'`,
    );
    checks.push({
      name: '无残留影子表 / 索引 / 序列',
      ok: residual.length === 0,
      detail: residual.length === 0 ? '无' : residual.map((row) => row.name).join(', '),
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

    const [worldCounts] = await wowDb.query<{
      zones: number;
      search_zones: number;
      objects: number;
      search_objects: number;
      object_spawns: number;
      gameobject_loot: number;
      vendors: number;
      vendor_sources: number;
      side_alliance: number;
      side_horde: number;
      quests: number;
      search_quests: number;
      quest_relations: number;
      quest_sources: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_zones) AS zones,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'zone') AS search_zones,
         (SELECT COUNT(*) FROM wowdb_objects) AS objects,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'object') AS search_objects,
         (SELECT COUNT(*) FROM wowdb_spawns WHERE entity_type = 'gameobject') AS object_spawns,
         (SELECT COUNT(*) FROM wowdb_loot_index WHERE loot_type = 'gameobject') AS gameobject_loot,
         (SELECT COUNT(*) FROM wowdb_vendors) AS vendors,
         (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'vendor') AS vendor_sources,
         (SELECT COUNT(*) FROM wowdb_creatures WHERE side = 1) AS side_alliance,
         (SELECT COUNT(*) FROM wowdb_creatures WHERE side = 2) AS side_horde,
         (SELECT COUNT(*) FROM wowdb_quests) AS quests,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'quest') AS search_quests,
         (SELECT COUNT(*) FROM wowdb_quest_relations) AS quest_relations,
         (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'quest') AS quest_sources`,
    );
    checks.push({
      name: 'search_index 区域 / 物体行数 == wowdb_zones / wowdb_objects',
      ok:
        Number(worldCounts?.zones) === Number(worldCounts?.search_zones) &&
        Number(worldCounts?.objects) === Number(worldCounts?.search_objects),
      detail: `zones=${worldCounts?.zones} search=${worldCounts?.search_zones} objects=${worldCounts?.objects} search=${worldCounts?.search_objects}`,
    });

    const [sourceCounts] = await worldDb.query<{
      objects: number;
      vendors: number;
      quests: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM gameobject_template) AS objects,
         (SELECT COUNT(*) FROM npc_vendor) AS vendors,
         (SELECT COUNT(*) FROM quest_template) AS quests`,
    );
    const objectRatio =
      Number(sourceCounts?.objects ?? 0) > 0
        ? Number(worldCounts?.objects ?? 0) / Number(sourceCounts?.objects ?? 0)
        : 0;
    checks.push({
      name: 'wowdb_objects ≥ 源库 gameobject_template × 98%',
      ok: objectRatio >= 0.98,
      detail: `wowdb=${worldCounts?.objects} source=${sourceCounts?.objects} ratio=${objectRatio.toFixed(4)}`,
    });
    const vendorRatio =
      Number(sourceCounts?.vendors ?? 0) > 0
        ? Number(worldCounts?.vendors ?? 0) / Number(sourceCounts?.vendors ?? 0)
        : 0;
    checks.push({
      name: 'wowdb_vendors ≥ 源库 npc_vendor × 98%',
      ok: vendorRatio >= 0.98,
      detail: `wowdb=${worldCounts?.vendors} source=${sourceCounts?.vendors} ratio=${vendorRatio.toFixed(4)} vendor_sources=${worldCounts?.vendor_sources}`,
    });

    checks.push({
      name: 'wowdb_creatures 阵营归属已推导（side 联盟 / 部落均非零）',
      ok: Number(worldCounts?.side_alliance ?? 0) > 0 && Number(worldCounts?.side_horde ?? 0) > 0,
      detail: `alliance=${worldCounts?.side_alliance} horde=${worldCounts?.side_horde}`,
    });

    checks.push({
      name: 'wowdb_spawns 存在 gameobject 刷新点且 loot_index 存在 gameobject 掉落行',
      ok:
        Number(worldCounts?.object_spawns ?? 0) > 0 &&
        Number(worldCounts?.gameobject_loot ?? 0) > 0,
      detail: `object_spawns=${worldCounts?.object_spawns} gameobject_loot=${worldCounts?.gameobject_loot}`,
    });

    checks.push({
      name: 'search_index 任务行数 == wowdb_quests',
      ok: Number(worldCounts?.quests) === Number(worldCounts?.search_quests),
      detail: `quests=${worldCounts?.quests} search=${worldCounts?.search_quests} relations=${worldCounts?.quest_relations} quest_sources=${worldCounts?.quest_sources}`,
    });

    const questRatio =
      Number(sourceCounts?.quests ?? 0) > 0
        ? Number(worldCounts?.quests ?? 0) / Number(sourceCounts?.quests ?? 0)
        : 0;
    checks.push({
      name: 'wowdb_quests ≥ 源库 quest_template × 98%',
      ok: questRatio >= 0.98,
      detail: `wowdb=${worldCounts?.quests} source=${sourceCounts?.quests} ratio=${questRatio.toFixed(4)}`,
    });

    checks.push({
      name: 'wowdb_quest_relations 与 quest 来源行非空',
      ok:
        Number(worldCounts?.quest_relations ?? 0) > 0 &&
        Number(worldCounts?.quest_sources ?? 0) > 0,
      detail: `relations=${worldCounts?.quest_relations} quest_sources=${worldCounts?.quest_sources}`,
    });

    const [spellCounts] = await wowDb.query<{
      spells: number;
      search_spells: number;
      mounts: number;
      search_mounts: number;
      trainers: number;
      recipes: number;
      relations: number;
      craft_sources: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_spells) AS spells,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'spell') AS search_spells,
         (SELECT COUNT(*) FROM wowdb_mounts) AS mounts,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'mount') AS search_mounts,
         (SELECT COUNT(*) FROM wowdb_trainers) AS trainers,
         (SELECT COUNT(*) FROM wowdb_recipes) AS recipes,
         (SELECT COUNT(*) FROM wowdb_spell_relations) AS relations,
         (SELECT COUNT(*) FROM wowdb_item_sources WHERE source_type = 'craft') AS craft_sources`,
    );
    checks.push({
      name: 'search_index 法术 / 坐骑行数 == wowdb_spells / wowdb_mounts',
      ok:
        Number(spellCounts?.spells) === Number(spellCounts?.search_spells) &&
        Number(spellCounts?.mounts) === Number(spellCounts?.search_mounts),
      detail: `spells=${spellCounts?.spells} search=${spellCounts?.search_spells} mounts=${spellCounts?.mounts} search=${spellCounts?.search_mounts}`,
    });

    const spellDbc = await new FileDbcSource(env.DBC_DIR).open(SPELL_LAYOUT);
    const sourceSpells = spellDbc.table.rowCount;
    const spellRatio = sourceSpells > 0 ? Number(spellCounts?.spells ?? 0) / sourceSpells : 0;
    checks.push({
      name: 'wowdb_spells ≥ Spell.dbc × 98%',
      ok: spellRatio >= 0.98,
      detail: `wowdb=${spellCounts?.spells} source=${sourceSpells} ratio=${spellRatio.toFixed(4)}`,
    });

    checks.push({
      name: '法术附属表（训练师 / 配方 / 关系 / craft 来源）非空',
      ok:
        Number(spellCounts?.trainers ?? 0) > 0 &&
        Number(spellCounts?.recipes ?? 0) > 0 &&
        Number(spellCounts?.relations ?? 0) > 0 &&
        Number(spellCounts?.craft_sources ?? 0) > 0,
      detail: `trainers=${spellCounts?.trainers} recipes=${spellCounts?.recipes} relations=${spellCounts?.relations} craft_sources=${spellCounts?.craft_sources}`,
    });

    const [dictCounts] = await wowDb.query<{
      item_sets: number;
      search_item_sets: number;
      achievements: number;
      search_achievements: number;
      factions: number;
      search_factions: number;
      titles: number;
      currencies: number;
      events: number;
      skill_lines: number;
      search_skills: number;
      achievement_criteria: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_item_sets) AS item_sets,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'item_set') AS search_item_sets,
         (SELECT COUNT(*) FROM wowdb_achievements) AS achievements,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'achievement') AS search_achievements,
         (SELECT COUNT(*) FROM wowdb_factions) AS factions,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'faction') AS search_factions,
         (SELECT COUNT(*) FROM wowdb_titles) AS titles,
         (SELECT COUNT(*) FROM wowdb_currencies) AS currencies,
         (SELECT COUNT(*) FROM wowdb_events) AS events,
         (SELECT COUNT(*) FROM wowdb_skill_lines) AS skill_lines,
         (SELECT COUNT(*) FROM wowdb_search_index WHERE entity_type = 'skill') AS search_skills,
         (SELECT COUNT(*) FROM wowdb_achievement_criteria) AS achievement_criteria`,
    );
    checks.push({
      name: 'search_index 套装 / 成就 / 阵营 / 专业行数 == 对应字典表',
      ok:
        Number(dictCounts?.item_sets) === Number(dictCounts?.search_item_sets) &&
        Number(dictCounts?.achievements) === Number(dictCounts?.search_achievements) &&
        Number(dictCounts?.factions) === Number(dictCounts?.search_factions) &&
        Number(dictCounts?.skill_lines) === Number(dictCounts?.search_skills),
      detail: `item_sets=${dictCounts?.item_sets} search=${dictCounts?.search_item_sets} achievements=${dictCounts?.achievements} search=${dictCounts?.search_achievements} factions=${dictCounts?.factions} search=${dictCounts?.search_factions} skill_lines=${dictCounts?.skill_lines} search=${dictCounts?.search_skills}`,
    });

    const [gameEventCount] = await worldDb.query<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM game_event',
    );
    checks.push({
      name: '字典表（头衔 / 货币 / 事件 / 成就标准）非空且 wowdb_events ≥ 源库 game_event × 98%',
      ok:
        Number(dictCounts?.titles ?? 0) > 0 &&
        Number(dictCounts?.currencies ?? 0) > 0 &&
        Number(dictCounts?.achievement_criteria ?? 0) > 0 &&
        Number(dictCounts?.events ?? 0) >= Number(gameEventCount?.cnt ?? 0) * 0.98,
      detail: `titles=${dictCounts?.titles} currencies=${dictCounts?.currencies} events=${dictCounts?.events} source_events=${gameEventCount?.cnt} criteria=${dictCounts?.achievement_criteria}`,
    });

    const [modelCounts] = await wowDb.query<{
      models: number;
      item_models: number;
      creature_models: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_models) AS models,
         (SELECT COUNT(*) FROM wowdb_models WHERE kind = 'item') AS item_models,
         (SELECT COUNT(*) FROM wowdb_models WHERE kind = 'creature') AS creature_models`,
    );
    checks.push({
      name: 'wowdb_models 物品 / 生物模型均非空',
      ok:
        Number(modelCounts?.item_models ?? 0) > 0 && Number(modelCounts?.creature_models ?? 0) > 0,
      detail: `models=${modelCounts?.models} item=${modelCounts?.item_models} creature=${modelCounts?.creature_models}`,
    });

    const [previewCounts] = await wowDb.query<{
      previews: number;
      preview_entities: number;
      item_previews: number;
      npc_previews: number;
      spell_previews: number;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM wowdb_previews) AS previews,
         (SELECT COUNT(DISTINCT CONCAT(entity_kind, ':', entity_id)) FROM wowdb_previews) AS preview_entities,
         (SELECT COUNT(*) FROM wowdb_previews WHERE entity_kind = 'item') AS item_previews,
         (SELECT COUNT(*) FROM wowdb_previews WHERE entity_kind = 'npc') AS npc_previews,
         (SELECT COUNT(*) FROM wowdb_previews WHERE entity_kind = 'spell') AS spell_previews`,
    );
    checks.push({
      name: 'wowdb_previews 物品 / NPC / 法术预览图均非空',
      ok:
        Number(previewCounts?.item_previews ?? 0) > 0 &&
        Number(previewCounts?.npc_previews ?? 0) > 0 &&
        Number(previewCounts?.spell_previews ?? 0) > 0,
      detail: `previews=${previewCounts?.previews} entities=${previewCounts?.preview_entities} item=${previewCounts?.item_previews} npc=${previewCounts?.npc_previews} spell=${previewCounts?.spell_previews}`,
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
    case 'dbc':
      await cmdDbc(args);
      break;
    case 'assets':
      await cmdAssets(args);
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
