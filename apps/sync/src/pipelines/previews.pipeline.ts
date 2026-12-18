import { createHash } from 'node:crypto';
import type { Logger } from 'pino';

import { mapWithConcurrency } from '../assets/concurrency.js';
import type { PreviewSource } from '../assets/preview-source.js';
import { extractLiveEntityIds } from '../extractors/live.extractor.js';
import { runEntitySync, type EntitySyncResult } from '../loaders/run-entity-sync.js';
import { PREVIEW_CARRY_OVER_OWNERS, PREVIEW_SCOPE_TABLES, shadowName } from '../loaders/scope.js';
import { buildSyncVersion, insertSyncRun, type TargetEnv } from '../loaders/sync-runs.js';
import type { WowDbClient } from '../loaders/target-db.js';
import {
  buildPreviewRecords,
  resolvePreviewTargets,
  type PreviewLiveSets,
  type PreviewRecord,
  type PreviewResource,
  type PreviewResourceImages,
} from '../parsers/preview.js';

const PREVIEW_COLUMNS = [
  'entity_kind',
  'entity_id',
  'image_key',
  'media_type',
  'label',
  'sort_order',
  'source_kind',
  'source_id',
  'source_path',
] as const satisfies readonly (keyof PreviewRecord)[];

const IMAGE_LIST_CONCURRENCY = 8;

const KIND_ORDER = { mount: 0, pet: 1, npc: 2 } as const;

export interface PreviewsSyncOptions {
  readonly targetEnv: TargetEnv;
  readonly redisUrl?: string;
  readonly redisKeyPrefix: string;
  /** 抽样映射资源数（按 mount → pet → npc、id 升序截取前 N 个），仅本地验证 */
  readonly limit?: number;
}

export type PreviewsSyncResult = EntitySyncResult;

/** 并发拉取每个资源的 image_files（assets 接口）；任何失败直接抛出由管道记 failed */
async function fetchImagesForResources(
  source: PreviewSource,
  resources: readonly PreviewResource[],
): Promise<PreviewResourceImages[]> {
  return mapWithConcurrency(resources, IMAGE_LIST_CONCURRENCY, async (resource) => {
    const images = await source.listImages(resource.kind, resource.id);
    return { ...resource, images };
  });
}

function previewFingerprint(resources: readonly PreviewResourceImages[]): string {
  const canonical = JSON.stringify(
    resources.map((resource) => ({
      kind: resource.kind,
      id: resource.id,
      targets: resource.targets,
      images: resource.images.map((image) => image.relativePath),
    })),
  );
  return `res_previews:${createHash('sha256').update(canonical).digest('hex').slice(0, 16)}`;
}

/**
 * 生态预览图端到端同步：acore-resouces 的 mount / pet / npc 资源 + assets image_files →
 * 按资源指向的物品 / NPC / 法术映射 → 仅保留线上已有实体的预览图行 → 影子表写入（1 张表）→
 * 质量守卫 → 原子切表。表为预览图管道独占，无共享表 carry-over；失败时删除影子表并标记 failed。
 */
export async function runPreviewsSync(
  wowDb: WowDbClient,
  previewSource: PreviewSource,
  options: PreviewsSyncOptions,
  log: Logger,
): Promise<PreviewsSyncResult> {
  const startedAt = Date.now();
  const limited = options.limit !== undefined;
  const limit = options.limit ?? 0;

  await previewSource.login();

  const [mounts, pets, npcs, itemIds, spellIds, creatureIds] = await Promise.all([
    previewSource.listResources('mount'),
    previewSource.listResources('pet'),
    previewSource.listResources('npc'),
    extractLiveEntityIds(wowDb, 'wowdb_items'),
    extractLiveEntityIds(wowDb, 'wowdb_spells'),
    extractLiveEntityIds(wowDb, 'wowdb_creatures'),
  ]);
  const live: PreviewLiveSets = { items: itemIds, spells: spellIds, creatures: creatureIds };

  const mapped = [...mounts, ...pets, ...npcs]
    .filter((resource) => resolvePreviewTargets(resource, live).length > 0)
    .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.id - b.id);
  const selected = limited ? mapped.slice(0, limit) : mapped;

  const sourceAnchor = `res_mount=${mounts.length};res_pet=${pets.length};res_npc=${npcs.length};mapped=${mapped.length}`;
  log.info(
    {
      resources: { mount: mounts.length, pet: pets.length, npc: npcs.length },
      live: { items: itemIds.size, spells: spellIds.size, creatures: creatureIds.size },
      mapped: mapped.length,
      selected: selected.length,
    },
    '预览图资源映射完成',
  );

  const resourcesWithImages = await fetchImagesForResources(previewSource, selected);
  const dbcFingerprint = previewFingerprint(resourcesWithImages);
  const syncVersion = buildSyncVersion(sourceAnchor, dbcFingerprint);
  const runId = await insertSyncRun(wowDb, {
    syncVersion,
    targetEnv: options.targetEnv,
    sourceWorldAnchor: sourceAnchor,
    dbcFingerprint,
  });

  return runEntitySync({
    wowDb,
    log,
    scopeTables: PREVIEW_SCOPE_TABLES,
    owners: PREVIEW_CARRY_OVER_OWNERS,
    syncVersion,
    runId,
    startedAt,
    redisUrl: options.redisUrl,
    redisKeyPrefix: options.redisKeyPrefix,
    successMessage: '预览图同步成功',
    failedExtra: { limited },
    write: async () => {
      const built = buildPreviewRecords(resourcesWithImages, live);
      const skipped = {
        unmappedResources: mounts.length + pets.length + npcs.length - mapped.length,
        unsupportedImages: built.stats.unsupportedImages,
        duplicateImages: built.stats.duplicateImages,
      };
      log.info({ records: built.records.length, stats: built.stats }, '预览图构建完成');

      const inserted = await wowDb.insertMany(
        shadowName('wowdb_previews'),
        PREVIEW_COLUMNS,
        built.records,
      );

      return {
        gate: { expectedItems: null, expectedCreatures: null, limited },
        stats: { build: built.stats, skipped, limited },
        writeLog: { previews: inserted },
      };
    },
  });
}
