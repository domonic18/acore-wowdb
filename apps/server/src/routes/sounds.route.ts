import { soundListQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';
import { z } from 'zod';

import * as soundService from '../services/sound.service.js';

const positiveIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, '声音 ID 必须为正整数')
  .transform(Number);

export const soundsRouter: IRouter = Router();

soundsRouter.get('/sounds', async (req, res) => {
  const query = soundListQuerySchema.parse(req.query);
  res.json(await soundService.listSounds(query));
});

soundsRouter.get('/sounds/:id', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await soundService.getSoundDetail(id));
});
