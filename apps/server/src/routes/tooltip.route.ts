import { tooltipEntityTypeSchema } from '@acore-wowdb/shared';
import cors from 'cors';
import { Router, type IRouter } from 'express';
import { z } from 'zod';

import {
  getTooltip,
  getTooltipBatch,
  type TooltipDynamicParams,
} from '../services/tooltip.service.js';

const positiveIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, '实体 ID 必须为正整数')
  .transform(Number);

const batchQuerySchema = z.object({
  keys: z.string().trim().min(1, 'keys 不能为空'),
});

const dynamicQuerySchema = z.object({
  ench: z
    .string()
    .regex(/^[1-9]\d*$/, 'ench 必须为正整数')
    .transform(Number)
    .optional(),
  gems: z
    .string()
    .regex(/^\d+(?::\d+){0,2}$/, 'gems 格式应为冒号分隔的最多 3 个数字')
    .transform((raw) => raw.split(':').map(Number))
    .optional(),
  pcs: z
    .string()
    .regex(/^[1-9]\d*(?::[1-9]\d*){0,9}$/, 'pcs 格式应为冒号分隔的最多 10 个正整数')
    .transform((raw) => raw.split(':').map(Number))
    .optional(),
});

const openTooltipCors = cors({
  origin: '*',
  methods: ['GET', 'OPTIONS'],
  credentials: false,
});

export const tooltipRouter: IRouter = Router();

tooltipRouter.use('/tooltip', openTooltipCors);

// batch 路由必须注册在 :type/:id 之前，避免把 "batch" 误当实体类型
tooltipRouter.get('/tooltip/batch', async (req, res) => {
  const { keys } = batchQuerySchema.parse(req.query);
  const summaries = await getTooltipBatch(keys);
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(summaries);
});

tooltipRouter.get('/tooltip/:type/:id', async (req, res) => {
  const entityType = tooltipEntityTypeSchema.parse(req.params.type);
  const id = positiveIdSchema.parse(req.params.id);
  const query = dynamicQuerySchema.parse(req.query);
  const params: TooltipDynamicParams = {
    ...(query.ench !== undefined ? { ench: query.ench } : {}),
    ...(query.gems !== undefined ? { gems: query.gems } : {}),
    ...(query.pcs !== undefined ? { pcs: query.pcs } : {}),
  };

  const payload = await getTooltip(entityType, id, params);
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(payload);
});
