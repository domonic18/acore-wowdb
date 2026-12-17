import { z } from 'zod';

export const MODEL_KINDS = ['item', 'creature'] as const;
export type ModelKind = (typeof MODEL_KINDS)[number];

/**
 * wowdb_models.textures_json 的元素：slot 为 M2 纹理槽序号（0 起），
 * key 为不带 .blp 扩展名的 COS 路径键（客户端拼 `.blp`）。
 */
export const modelTextureSchema = z.object({
  slot: z.number().int().min(0).max(31),
  key: z.string().min(1).max(255),
});
export type ModelTexture = z.infer<typeof modelTextureSchema>;

export const modelTexturesSchema = z.array(modelTextureSchema).max(32);

/** 实体详情内嵌的 3D 模型引用（m2Key / skinKey 同样不带扩展名） */
export const entityModelSchema = z.object({
  m2Key: z.string().min(1).max(255),
  skinKey: z.string().min(1).max(255),
  textures: modelTexturesSchema,
});
export type EntityModel = z.infer<typeof entityModelSchema>;
