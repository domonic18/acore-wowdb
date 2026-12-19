import { z } from 'zod';

import { paginationQuerySchema } from './common.js';
import { npcDropSchema, npcSpawnSchema } from './creature.js';

/** 列表筛选的整型入参：空串视为未传 */
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce.number().int().min(min).max(max).optional(),
  );

/** `-` 前缀表示降序 */
export const OBJECT_SORT_VALUES = ['id', '-id', 'name', '-name'] as const;
export type ObjectSort = (typeof OBJECT_SORT_VALUES)[number];

export const objectListQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(50).optional(),
  /** gameobject_template.type（SharedDefines.h GameObjectTypes） */
  type: optionalInt(0, 35),
  /** 需求技能 ID（182 草药 / 186 采矿 / 356 钓鱼 / 633 开锁）；0 表示无需求 */
  reqSkillId: optionalInt(0, 1000),
  sort: z.enum(OBJECT_SORT_VALUES).default('id'),
});
export type ObjectListQuery = z.infer<typeof objectListQuerySchema>;

const nonNegative = z.number().int().min(0);

/** 物体列表行：仓储层 snake_case 列已映射为 camelCase */
export const objectSummarySchema = z.object({
  id: z.number().int().positive(),
  nameZh: z.string().min(1),
  nameEn: z.string().default(''),
  objectType: nonNegative.max(35),
  displayId: nonNegative,
  reqSkillId: nonNegative,
  reqSkillValue: nonNegative,
  zoneId: z.number().int().positive().nullable(),
  cuFlags: nonNegative,
});
export type ObjectSummary = z.infer<typeof objectSummarySchema>;

/** wowdb_objects.detail_json 的结构：gameobject_template(_addon) 原值 + Lock.dbc 解析，全部带默认值 */
export const objectDetailJsonSchema = z.object({
  /** gameobject_template_addon.faction */
  faction: nonNegative.default(0),
  /** gameobject_template_addon.flags（GameObjectFlags 位掩码） */
  flags: nonNegative.default(0),
  minGold: nonNegative.default(0),
  maxGold: nonNegative.default(0),
  size: z.number().min(0).default(1),
  /** Data0–Data9 原始值 */
  data: z.array(z.number().int()).max(10).default([]),
  /** 交互光标名（如 Attack / Loot / Interact） */
  iconName: z.string().default(''),
  castBarCaptionZh: z.string().default(''),
  /** Lock.dbc ID（箱子 / 钓鱼池等上锁物件） */
  lockId: nonNegative.default(0),
  /** 掉落模板 ID（CHEST.Data1 / FISHINGHOLE.Data1） */
  lootId: nonNegative.default(0),
  /** 开启所需技能中文名（LockType.dbc：开锁 / 草药学 / 采矿 / 钓鱼），无锁为空 */
  reqSkillNameZh: z.string().default(''),
});
export type ObjectDetailJson = z.infer<typeof objectDetailJsonSchema>;

/** GET /objects/:id 出参：列表字段 + 区域名 + 解析后的 detail_json */
export const objectDetailSchema = objectSummarySchema.extend({
  zoneNameZh: z.string().default(''),
  zoneNameEn: z.string().default(''),
  detail: objectDetailJsonSchema,
});
export type ObjectDetail = z.infer<typeof objectDetailSchema>;

/** GET /objects/:id/spawns 出参行与 NPC 刷新点同构 */
export const objectSpawnSchema = npcSpawnSchema;
export type ObjectSpawn = z.infer<typeof objectSpawnSchema>;

/** GET /objects/:id/loot 出参行（箱子 / 钓鱼池掉落）与 NPC 掉落同构 */
export const objectLootSchema = npcDropSchema;
export type ObjectLoot = z.infer<typeof objectLootSchema>;
