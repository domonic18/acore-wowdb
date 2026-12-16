import { objectListQuerySchema, paginationQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';
import { z } from 'zod';

import * as objectService from '../services/object.service.js';
import * as questService from '../services/quest.service.js';

const positiveIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, '物体 ID 必须为正整数')
  .transform(Number);

export const objectsRouter: IRouter = Router();

objectsRouter.get('/objects', async (req, res) => {
  const query = objectListQuerySchema.parse(req.query);
  const result = await objectService.listObjects(query);
  res.json(result);
});

objectsRouter.get('/objects/:id', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const object = await objectService.getObjectDetail(id);
  res.json(object);
});

objectsRouter.get('/objects/:id/spawns', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const spawns = await objectService.getObjectSpawns(id, pagination);
  res.json(spawns);
});

objectsRouter.get('/objects/:id/loot', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const loot = await objectService.getObjectLoot(id, pagination);
  res.json(loot);
});

objectsRouter.get('/objects/:id/quests', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await questService.getObjectQuests(id));
});
