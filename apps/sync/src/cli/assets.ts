import { modelTexturesSchema } from '@acore-wowdb/shared';
import { z } from 'zod';

import { runAssetsUpload } from '../assets/assets-pipeline.js';
import { createUploader, type Uploader } from '../assets/cos-uploader.js';
import { createIconSource, type IconSource } from '../assets/icon-source.js';
import { createLocalUploader } from '../assets/local-uploader.js';
import { createS3Uploader } from '../assets/s3-uploader.js';
import {
  openMpqMapSource,
  parseWorldMapAreaRows,
  planMapTextures,
} from '../assets/map-textures.js';
import { runMapsUpload } from '../assets/maps-pipeline.js';
import { openMpqModelSource } from '../assets/models-mpq.js';
import {
  buildModelCatalog,
  runModelsUpload,
  type ModelCatalogSourceRow,
} from '../assets/models-pipeline.js';
import { openMpqIconSource } from '../assets/mpq-icon-source.js';
import { createFfmpegPngTranscoder } from '../assets/png-transcoder.js';
import {
  buildPreviewCatalog,
  runPreviewsUpload,
  type PreviewCatalogSourceRow,
} from '../assets/previews-pipeline.js';
import { createSharpWebpTranscoder } from '../assets/webp-transcoder.js';
import { cosEnvSchema, env, s3EnvSchema, type SyncEnv } from '../config/env.js';
import { FileDbcSource } from '../extractors/dbc/dbc-source.js';
import { WORLD_MAP_AREA_LAYOUT } from '../extractors/dbc/layouts.js';
import { createWowDb } from '../loaders/target-db.js';
import { logger } from '../logger.js';
import { previewsSourceFromEnv, requireAcoreResEnv, wowDbConfig } from './context.js';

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

/** 四条资产管线共用出口；local/cos 沿用 COS_PREFIX，s3 使用独立的 S3_PREFIX（默认均为 wowdb）。 */
export function createAssetsUploader(source: SyncEnv = env): {
  readonly uploader: Uploader;
  readonly keyPrefix: string;
} {
  if (source.ASSETS_SINK === 'local') {
    return { uploader: createLocalUploader(source.LOCAL_ASSETS_DIR), keyPrefix: source.COS_PREFIX };
  }
  if (source.ASSETS_SINK === 's3') {
    const parsed = s3EnvSchema.safeParse(source);
    if (!parsed.success) {
      throw new Error(
        `ASSETS_SINK=s3 但 S3 配置不全：${z.prettifyError(parsed.error)}（见 .env.example [S3 兼容资产上传]，或改 ASSETS_SINK=local）`,
      );
    }
    return {
      uploader: createS3Uploader({
        endpoint: parsed.data.S3_ENDPOINT,
        accessKeyId: parsed.data.S3_ACCESS_KEY_ID,
        secretAccessKey: parsed.data.S3_SECRET_ACCESS_KEY,
        bucket: parsed.data.S3_BUCKET,
        region: parsed.data.S3_REGION,
      }),
      keyPrefix: parsed.data.S3_PREFIX,
    };
  }
  const parsed = cosEnvSchema.safeParse(source);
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

export async function runAssetsCommand(args: readonly string[]): Promise<void> {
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
