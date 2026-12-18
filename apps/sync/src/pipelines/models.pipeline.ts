import type { Logger } from 'pino';

import { mapWithConcurrency } from '../assets/concurrency.js';
import { openMpqModelSource, type ModelFileSource } from '../assets/models-mpq.js';
import {
  buildModelRecords,
  collectModelCandidates,
  type ModelBuildSkipped,
  type ModelCandidate,
  type ModelRecord,
} from '../builders/model.builder.js';
import type { DbcSource } from '../extractors/dbc/dbc-source.js';
import { extractLiveDisplayIds } from '../extractors/live.extractor.js';
import { extractModelDbcTables } from '../extractors/model.extractor.js';
import { runEntitySync, type EntitySyncResult } from '../loaders/run-entity-sync.js';
import { MODEL_CARRY_OVER_OWNERS, MODEL_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { buildSyncVersion, insertSyncRun, type TargetEnv } from '../loaders/sync-runs.js';
import type { WowDbClient } from '../loaders/target-db.js';
import { buildItemModelIndex, parseM2TextureDefs, type M2TextureDef } from '../parsers/model.js';

const MODEL_COLUMNS = [
  'kind',
  'display_id',
  'm2_key',
  'skin_key',
  'textures_json',
] as const satisfies readonly (keyof ModelRecord)[];

const M2_READ_CONCURRENCY = 16;

export interface ModelsSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  /** MPQ 归档目录（与地图贴图管线同口径，读 last-wins） */
  readonly mpqDir: string;
  /** 抽样条数（候选按物品 → 生物、display ID 升序截取前 N 条），仅本地验证 */
  readonly limit?: number;
}

export type ModelsSyncResult = EntitySyncResult;

/** 并发读取候选 M2 并解析贴图表；读取失败 / 解析失败的模型不进表（由 builder 计入 unreadableModels） */
async function readM2TextureDefs(
  source: ModelFileSource,
  modelKeys: readonly string[],
): Promise<Map<string, readonly M2TextureDef[]>> {
  const unique = [...new Set(modelKeys)].sort();
  const results = await mapWithConcurrency(unique, M2_READ_CONCURRENCY, async (key) => {
    const data = await source.readFile(`${key}.m2`);
    if (!data) return null;
    const parsed = parseM2TextureDefs(data);
    return parsed ? ([key, parsed] as const) : null;
  });
  const defs = new Map<string, readonly M2TextureDef[]>();
  for (const result of results) {
    if (result) defs.set(result[0], result[1]);
  }
  return defs;
}

/**
 * 3D 模型域端到端同步：ItemDisplayInfo / CreatureDisplayInfo / CreatureModelData 三个 DBC +
 * 线上物品 / 生物 display 集合 + MPQ 文件索引 → 仅线上已有 display 的模型行（M2 + SKIN + 纹理键）→
 * 影子表写入（1 张表）→ 质量守卫 → 原子切表。
 * 表为模型管道独占，无共享表 carry-over；失败时删除影子表并标记 failed，绝不切表。
 */
export async function runModelsSync(
  wowDb: WowDbClient,
  dbcSource: DbcSource,
  options: ModelsSyncOptions,
  log: Logger,
): Promise<ModelsSyncResult> {
  const startedAt = Date.now();
  const limited = options.limit !== undefined;
  const limit = options.limit ?? 0;

  const modelSource = await openMpqModelSource(options.mpqDir);
  try {
    const [dbc, liveDisplayIds] = await Promise.all([
      extractModelDbcTables(dbcSource),
      extractLiveDisplayIds(wowDb),
    ]);
    const fileKeys = modelSource.fileKeys;
    const itemModelIndex = buildItemModelIndex(fileKeys);
    const collected = collectModelCandidates(dbc.tables, liveDisplayIds, {
      fileKeys,
      itemModelIndex,
    });
    const candidates: readonly ModelCandidate[] = limited
      ? collected.candidates.slice(0, limit)
      : collected.candidates;

    // 模型行随源库 display 集合与客户端 MPQ 文件清单变化；DBC 变更由指纹覆盖
    const sourceAnchor = `live_item_displays=${liveDisplayIds.itemDisplayIds.size};live_creature_displays=${liveDisplayIds.creatureDisplayIds.size};mpq_files=${fileKeys.size}`;
    log.info(
      {
        itemDisplays: liveDisplayIds.itemDisplayIds.size,
        creatureDisplays: liveDisplayIds.creatureDisplayIds.size,
        fileKeys: fileKeys.size,
        candidates: candidates.length,
        skipped: collected.skipped,
      },
      '模型候选收集完成',
    );

    const syncVersion = buildSyncVersion(sourceAnchor, dbc.dbcFingerprint);
    const runId = await insertSyncRun(wowDb, {
      syncVersion,
      targetEnv: options.targetEnv,
      sourceWorldAnchor: sourceAnchor,
      dbcFingerprint: dbc.dbcFingerprint,
    });

    return await runEntitySync({
      wowDb,
      log,
      scopeTables: MODEL_SCOPE_TABLES,
      owners: MODEL_CARRY_OVER_OWNERS,
      syncVersion,
      runId,
      startedAt,
      redisUrl: options.redisUrl,
      redisKeyPrefix: options.redisKeyPrefix,
      successMessage: '模型同步成功',
      failedExtra: { limited },
      write: async () => {
        const textureDefs = await readM2TextureDefs(
          modelSource,
          candidates.map((candidate) => candidate.modelKey),
        );
        const built = buildModelRecords(candidates, {
          tables: dbc.tables,
          fileKeys,
          textureDefs,
        });
        const skipped: ModelBuildSkipped = {
          ...collected.skipped,
          unreadableModels: built.unreadableModels,
        };
        log.info(
          {
            models: built.models.length,
            unreadableModels: built.unreadableModels,
            skipped,
          },
          '模型构建完成',
        );

        const inserted = await wowDb.insertMany(
          shadowName('wowdb_models'),
          MODEL_COLUMNS,
          built.models,
        );

        return {
          gate: { expectedItems: null, expectedCreatures: null, limited },
          stats: { skipped, limited },
          writeLog: { models: inserted },
        };
      },
    });
  } finally {
    await modelSource.close();
  }
}
