import { z } from 'zod';

/** 对外 Tooltip 支持的实体类型（与 Wowhead 口径对齐，并扩展 npc / object） */
export const tooltipEntityTypeSchema = z.enum([
  'item',
  'spell',
  'quest',
  'achievement',
  'itemset',
  'npc',
  'object',
]);
export type TooltipEntityType = z.infer<typeof tooltipEntityTypeSchema>;

export const tooltipLineSchema = z.object({
  text: z.string(),
  /** CSS 颜色（品质色 / 绿字效果 / 灰字需求），缺省由渲染端按默认色处理 */
  color: z.string().optional(),
  /** 缩进层级（0–4），用于套装件数与触发效果缩进 */
  indent: z.number().int().min(0).max(4).optional(),
});
export type TooltipLine = z.infer<typeof tooltipLineSchema>;

/** 纯游戏原版黑框 Tooltip 载荷：结构化行数组，绝不含 HTML 或未解析的 $s1 占位符 */
export const tooltipPayloadSchema = z.object({
  /** 形如 item:49623 */
  key: z.string().regex(/^[a-z]+:\d+$/),
  entityType: tooltipEntityTypeSchema,
  id: z.number().int().positive(),
  nameZh: z.string(),
  nameEn: z.string().default(''),
  quality: z.number().int().min(-1).max(7),
  icon: z.string().default(''),
  lines: z.array(tooltipLineSchema),
  url: z.string().min(1).optional(),
});
export type TooltipPayload = z.infer<typeof tooltipPayloadSchema>;

/** 批量链接增强接口的精简摘要（仅用于着色 / 插图标 / 改名） */
export const tooltipBatchSummarySchema = z.object({
  key: z.string().regex(/^[a-z]+:\d+$/),
  nameZh: z.string(),
  quality: z.number().int().min(-1).max(7),
  icon: z.string().default(''),
});
export type TooltipBatchSummary = z.infer<typeof tooltipBatchSummarySchema>;
