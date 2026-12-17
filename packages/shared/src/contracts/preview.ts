import { z } from 'zod';

export const PREVIEW_ENTITY_KINDS = ['item', 'npc', 'spell'] as const;
export type PreviewEntityKind = (typeof PREVIEW_ENTITY_KINDS)[number];

export const PREVIEW_SOURCE_KINDS = ['mount', 'pet', 'npc'] as const;
export type PreviewSourceKind = (typeof PREVIEW_SOURCE_KINDS)[number];

export const PREVIEW_MEDIA_TYPES = ['image/png', 'image/gif', 'image/jpeg', 'image/webp'] as const;
export type PreviewMediaType = (typeof PREVIEW_MEDIA_TYPES)[number];

/**
 * 实体详情内嵌的生态预览图条目：key 为不带前导斜杠的 COS 路径键
 * （`<source_kind>/<sha1(relative_path)[0:20]><ext>`），客户端拼 `${ASSET_BASE}/previews/${key}`。
 */
export const entityPreviewSchema = z.object({
  key: z.string().min(1).max(255),
  mediaType: z.enum(PREVIEW_MEDIA_TYPES),
  label: z.string().max(255).default(''),
});
export type EntityPreview = z.infer<typeof entityPreviewSchema>;

export const entityPreviewsSchema = z.array(entityPreviewSchema).max(40);
