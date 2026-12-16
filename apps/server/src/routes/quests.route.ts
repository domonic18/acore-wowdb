import { questListQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';
import { z } from 'zod';

import * as questService from '../services/quest.service.js';

const positiveIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, '任务 ID 必须为正整数')
  .transform(Number);

export const questsRouter: IRouter = Router();

questsRouter.get('/quests', async (req, res) => {
  const query = questListQuerySchema.parse(req.query);
  const result = await questService.listQuests(query);
  res.json(result);
});

questsRouter.get('/quests/categories', async (_req, res) => {
  res.json(await questService.getQuestCategories());
});

questsRouter.get('/quests/:id', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await questService.getQuestDetail(id));
});
