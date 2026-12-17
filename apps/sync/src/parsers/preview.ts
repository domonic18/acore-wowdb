import { createHash } from 'node:crypto';
import type { PreviewEntityKind, PreviewMediaType, PreviewSourceKind } from '@acore-wowdb/shared';
import type { PreviewsTable } from '@acore-wowdb/db';

export type PreviewRecord = Omit<PreviewsTable, 'id'>;

export interface PreviewTargets {
  readonly spellId: number | null;
  readonly itemId: number | null;
  readonly npcId: number | null;
}

/** acore-resouces 的资源（mount / pet / npc）经归一化后的最小字段集 */
export interface PreviewResource {
  readonly kind: PreviewSourceKind;
  readonly id: number;
  readonly name: string;
  readonly targets: PreviewTargets;
}

export interface PreviewImage {
  readonly relativePath: string;
  readonly name: string;
}

export interface PreviewResourceImages extends PreviewResource {
  readonly images: readonly PreviewImage[];
}

/** 线上已有实体 ID 集合：预览图只挂到线上可访问的实体 */
export interface PreviewLiveSets {
  readonly items: ReadonlySet<number>;
  readonly spells: ReadonlySet<number>;
  readonly creatures: ReadonlySet<number>;
}

export interface ResolvedPreviewTarget {
  readonly entityKind: PreviewEntityKind;
  readonly entityId: number;
}

export interface PreviewBuildStats {
  /** 有至少一个线上目标实体的资源数 */
  readonly mappedResources: number;
  /** 无任何线上目标实体而被跳过的资源数 */
  readonly unmappedResources: number;
  /** 参与构建的资源图片数（含重复 / 不支持格式） */
  readonly resourceImages: number;
  /** 不支持的扩展名（非 png / gif / jpg / jpeg / webp） */
  readonly unsupportedImages: number;
  /** 同一实体重复图片（image_key 相同，保留先出现者） */
  readonly duplicateImages: number;
  readonly records: number;
  /** 去重后的目标实体数 */
  readonly entities: number;
  readonly itemRecords: number;
  readonly npcRecords: number;
  readonly spellRecords: number;
}

export interface PreviewBuildResult {
  readonly records: readonly PreviewRecord[];
  readonly stats: PreviewBuildStats;
}

const SOURCE_ORDER: readonly PreviewSourceKind[] = ['mount', 'pet', 'npc'];

const MEDIA_TYPES: Readonly<Record<string, PreviewMediaType>> = {
  png: 'image/png',
  gif: 'image/gif',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const MAX_LABEL_LENGTH = 255;
const IMAGE_KEY_HASH_LENGTH = 20;

function extensionOf(path: string): string {
  const base = path.slice(path.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

/** 扩展名 → 媒体类型；不支持返回 null（该图片跳过，不阻断整条资源） */
export function previewMediaType(path: string): PreviewMediaType | null {
  return MEDIA_TYPES[extensionOf(path)] ?? null;
}

/**
 * COS 对象键前缀（不含 `<COS_PREFIX>/previews/`）：源种类 + 相对路径 SHA-1 前 20 位 + 小写扩展名。
 * 用哈希避免相对路径里的中文 / 空格 / 超长文件名进入对象键，源种类前缀防止不同资源目录同名文件互撞。
 */
export function previewImageKey(sourceKind: PreviewSourceKind, relativePath: string): string {
  const hash = createHash('sha1')
    .update(relativePath)
    .digest('hex')
    .slice(0, IMAGE_KEY_HASH_LENGTH);
  const ext = extensionOf(relativePath);
  return ext ? `${sourceKind}/${hash}.${ext}` : `${sourceKind}/${hash}`;
}

/** 图片文件名（去扩展名）作为展示标签；超长截断到 255 字符 */
export function previewImageLabel(nameOrPath: string): string {
  const base = nameOrPath.slice(nameOrPath.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  const label = (dot > 0 ? base.slice(0, dot) : base).trim();
  return label.slice(0, MAX_LABEL_LENGTH);
}

/** 资源指向的线上实体，固定顺序 item → npc → spell（与实体详情页挂载顺序一致） */
export function resolvePreviewTargets(
  resource: Pick<PreviewResource, 'targets'>,
  live: PreviewLiveSets,
): ResolvedPreviewTarget[] {
  const resolved: ResolvedPreviewTarget[] = [];
  const { itemId, npcId, spellId } = resource.targets;
  if (itemId !== null && live.items.has(itemId)) {
    resolved.push({ entityKind: 'item', entityId: itemId });
  }
  if (npcId !== null && live.creatures.has(npcId)) {
    resolved.push({ entityKind: 'npc', entityId: npcId });
  }
  if (spellId !== null && live.spells.has(spellId)) {
    resolved.push({ entityKind: 'spell', entityId: spellId });
  }
  return resolved;
}

function compareResources(a: PreviewResource, b: PreviewResource): number {
  const kindDiff = SOURCE_ORDER.indexOf(a.kind) - SOURCE_ORDER.indexOf(b.kind);
  return kindDiff !== 0 ? kindDiff : a.id - b.id;
}

/**
 * 资源 + 图片 → wowdb_previews 行：按（资源种类, id）排序，每个目标实体按图片源顺序编号 sort_order；
 * 同一实体对同一 image_key 只保留先出现的行（同图多处引用不重复展示）。
 */
export function buildPreviewRecords(
  resources: readonly PreviewResourceImages[],
  live: PreviewLiveSets,
): PreviewBuildResult {
  const records: PreviewRecord[] = [];
  const seen = new Set<string>();
  const entities = new Set<string>();
  let mappedResources = 0;
  let unmappedResources = 0;
  let resourceImages = 0;
  let unsupportedImages = 0;
  let duplicateImages = 0;
  let itemRecords = 0;
  let npcRecords = 0;
  let spellRecords = 0;

  for (const resource of [...resources].sort(compareResources)) {
    const targets = resolvePreviewTargets(resource, live);
    if (targets.length === 0) {
      unmappedResources += 1;
      continue;
    }
    mappedResources += 1;
    resourceImages += resource.images.length;

    for (const target of targets) {
      let sortOrder = 0;
      for (const image of resource.images) {
        const mediaType = previewMediaType(image.relativePath);
        if (!mediaType) {
          unsupportedImages += 1;
          continue;
        }
        const imageKey = previewImageKey(resource.kind, image.relativePath);
        const dedupeKey = `${target.entityKind}:${target.entityId}:${imageKey}`;
        if (seen.has(dedupeKey)) {
          duplicateImages += 1;
          continue;
        }
        seen.add(dedupeKey);
        entities.add(`${target.entityKind}:${target.entityId}`);
        records.push({
          entity_kind: target.entityKind,
          entity_id: target.entityId,
          image_key: imageKey,
          media_type: mediaType,
          label: previewImageLabel(image.name || image.relativePath),
          sort_order: sortOrder,
          source_kind: resource.kind,
          source_id: resource.id,
          source_path: image.relativePath,
        });
        sortOrder += 1;
        if (target.entityKind === 'item') itemRecords += 1;
        else if (target.entityKind === 'npc') npcRecords += 1;
        else spellRecords += 1;
      }
    }
  }

  return {
    records,
    stats: {
      mappedResources,
      unmappedResources,
      resourceImages,
      unsupportedImages,
      duplicateImages,
      records: records.length,
      entities: entities.size,
      itemRecords,
      npcRecords,
      spellRecords,
    },
  };
}
