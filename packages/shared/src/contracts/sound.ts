import { z } from 'zod';

import { optionalInt, paginationQuerySchema } from './common.js';

const nonNegative = z.number().int().min(0);
const positive = z.number().int().positive();
/** DBC 的 FLOAT 列（volume / 距离）允许小数 */
const nonNegativeNumber = z.number().min(0);

// ------------------------------------------------------------
// 声音列表 / 详情
// ------------------------------------------------------------

/** `-` 前缀表示降序 */
export const SOUND_SORT_VALUES = ['id', '-id', 'name', '-name'] as const;
export type SoundSort = (typeof SOUND_SORT_VALUES)[number];

export const soundListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** SoundEntries.SoundType */
  type: optionalInt(0, 255),
  sort: z.enum(SOUND_SORT_VALUES).default('id'),
});
export type SoundListQuery = z.infer<typeof soundListQuerySchema>;

/** wowdb_sounds.files_json 的元素：slot 为 SoundEntries File_1..10 的 1 起序号，key 为 COS 音频对象名 */
export const soundFileSchema = z.object({
  slot: z.number().int().min(1).max(10),
  path: z.string().min(1),
  key: z.string().min(1),
});
export type SoundFile = z.infer<typeof soundFileSchema>;

export const soundFilesSchema = z.array(soundFileSchema).max(10);

/** 声音列表行；name 为 SoundEntries 的英文内部名（DBC 无本地化列） */
export const soundSummarySchema = z.object({
  id: positive,
  soundType: nonNegative.max(255),
  name: z.string(),
  directoryBase: z.string().default(''),
  files: soundFilesSchema,
});
export type SoundSummary = z.infer<typeof soundSummarySchema>;

/** 声音详情页的关联 NPC 行（activity / source 说明该 NPC 为何引用此声音） */
export const soundNpcRefSchema = z.object({
  id: positive,
  nameZh: z.string(),
  nameEn: z.string().default(''),
  subNameZh: z.string().default(''),
  rankType: nonNegative,
  activity: z.string().default(''),
  source: z.string().default(''),
});
export type SoundNpcRef = z.infer<typeof soundNpcRefSchema>;

export const soundSpellRefSchema = z.object({
  id: positive,
  nameZh: z.string(),
  nameEn: z.string().default(''),
  rankZh: z.string().default(''),
  icon: z.string().default(''),
  schoolMask: nonNegative,
  activity: z.string().default(''),
});
export type SoundSpellRef = z.infer<typeof soundSpellRefSchema>;

export const soundItemRefSchema = z.object({
  id: positive,
  nameZh: z.string(),
  nameEn: z.string().default(''),
  icon: z.string().default(''),
  quality: z.number().int().min(-1).max(7),
  activity: z.string().default(''),
});
export type SoundItemRef = z.infer<typeof soundItemRefSchema>;

export const soundDetailSchema = soundSummarySchema.extend({
  volume: nonNegativeNumber,
  flags: nonNegative,
  minDistance: nonNegativeNumber,
  distanceCutoff: nonNegativeNumber,
  npcs: z.array(soundNpcRefSchema).max(100),
  spells: z.array(soundSpellRefSchema).max(100),
  items: z.array(soundItemRefSchema).max(100),
});
export type SoundDetail = z.infer<typeof soundDetailSchema>;

// ------------------------------------------------------------
// 实体详情内嵌的声音列表（NPC / 法术 / 物品）
// ------------------------------------------------------------

/** 实体详情页「声音」区的单行：activity 为空表示无活动语义（如 creature_text 台词） */
export const entitySoundSchema = z.object({
  soundId: positive,
  name: z.string(),
  soundType: nonNegative.max(255),
  activity: z.string().default(''),
  /** 仅 NPC 关联有来源（sound_data / npc_sounds / creature_text），法术与物品为空串 */
  source: z.string().default(''),
  files: soundFilesSchema,
});
export type EntitySound = z.infer<typeof entitySoundSchema>;
