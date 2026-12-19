import { positiveIdParamSchema, questListQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';

import * as questService from '../services/quest.service.js';

const questIdSchema = positiveIdParamSchema('任务');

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
  const id = questIdSchema.parse(req.params.id);
  res.json(await questService.getQuestDetail(id));
});
