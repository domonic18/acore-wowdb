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

/** 插槽颜色（ItemSocketColor：1 多彩 / 2 红 / 4 黄 / 8 蓝；3.3.5a 没有棱彩插槽） */
export const tooltipSocketColorSchema = z.enum(['meta', 'red', 'yellow', 'blue']);
export type TooltipSocketColor = z.infer<typeof tooltipSocketColorSchema>;

/** 多色行的一段（如「职业：」后的职业色名字） */
export const tooltipLinePartSchema = z.object({
  text: z.string(),
  color: z.string().optional(),
});
export type TooltipLinePart = z.infer<typeof tooltipLinePartSchema>;

/**
 * 行模型：「text 回退 + 结构化可选字段」——`text` 永远是完整纯文本（已部署的老 SDK 与
 * MCP get_item 只读 text），其余字段全部可选且可由 text 推导，缺省时渲染结果与纯文本一致。
 */
export const tooltipLineSchema = z
  .object({
    text: z.string(),
    /** CSS 颜色（品质色 / 绿字效果 / 灰字需求），缺省由渲染端按默认色处理 */
    color: z.string().optional(),
    /** 缩进层级（0–4），用于套装件数与触发效果缩进 */
    indent: z.number().int().min(0).max(4).optional(),
    /** 右对齐列（槽位｜类型、伤害｜速度），必须是 text 的后缀 */
    right: z.string().min(1).optional(),
    /** 灰色小字后缀（评级换算「（2.48% @ 等级 80）」），必须是 text 的后缀 */
    small: z.string().min(1).optional(),
    /** 金钱行：铜币总数；约定 text = `<label>：<formatMoney(copper)>`，渲染方取「：」前的 label 后接金 / 银 / 铜币图标 */
    copper: z.number().int().min(0).optional(),
    /** 行首插槽图标 */
    socket: tooltipSocketColorSchema.optional(),
    /** 多色行；各段 text 拼接必须等于 text */
    parts: z.array(tooltipLinePartSchema).max(12).optional(),
  })
  .superRefine((line, ctx) => {
    if (line.right !== undefined && !line.text.endsWith(line.right)) {
      ctx.addIssue({ code: 'custom', path: ['right'], message: 'right 必须是 text 的后缀' });
    }
    if (line.small !== undefined && !line.text.endsWith(line.small)) {
      ctx.addIssue({ code: 'custom', path: ['small'], message: 'small 必须是 text 的后缀' });
    }
    if (line.parts !== undefined && line.parts.map((part) => part.text).join('') !== line.text) {
      ctx.addIssue({ code: 'custom', path: ['parts'], message: 'parts 各段拼接必须等于 text' });
    }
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
  /** 头部图标绝对地址（服务端由资产域拼装；渲染方校验 scheme / 长度 / 扩展名后使用） */
  iconUrl: z
    .string()
    .regex(/^https?:\/\//)
    .max(256)
    .optional(),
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
