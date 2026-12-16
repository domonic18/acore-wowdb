import { npcListQuerySchema, paginationQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';
import { z } from 'zod';

import * as npcService from '../services/npc.service.js';
import * as questService from '../services/quest.service.js';
import * as spellService from '../services/spell.service.js';

const positiveIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, 'NPC ID 必须为正整数')
  .transform(Number);

export const npcsRouter: IRouter = Router();

npcsRouter.get('/npcs', async (req, res) => {
  const query = npcListQuerySchema.parse(req.query);
  const result = await npcService.listNpcs(query);
  res.json(result);
});

npcsRouter.get('/npcs/:id', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const npc = await npcService.getNpcDetail(id);
  res.json(npc);
});

npcsRouter.get('/npcs/:id/drops', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const drops = await npcService.getNpcDrops(id, pagination);
  res.json(drops);
});

npcsRouter.get('/npcs/:id/spawns', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const spawns = await npcService.getNpcSpawns(id, pagination);
  res.json(spawns);
});

npcsRouter.get('/npcs/:id/sells', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  const pagination = paginationQuerySchema.parse(req.query);
  const sells = await npcService.getNpcSells(id, pagination);
  res.json(sells);
});

npcsRouter.get('/npcs/:id/quests', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await questService.getNpcQuests(id));
});

npcsRouter.get('/npcs/:id/trains', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await spellService.getNpcTrains(id));
});
