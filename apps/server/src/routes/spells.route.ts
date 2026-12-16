import { spellListQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';
import { z } from 'zod';

import * as spellService from '../services/spell.service.js';

const positiveIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, '法术 ID 必须为正整数')
  .transform(Number);

export const spellsRouter: IRouter = Router();

spellsRouter.get('/spells', async (req, res) => {
  const query = spellListQuerySchema.parse(req.query);
  res.json(await spellService.listSpells(query));
});

spellsRouter.get('/spells/:id', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await spellService.getSpellDetail(id));
});

spellsRouter.get('/spells/:id/related', async (req, res) => {
  const id = positiveIdSchema.parse(req.params.id);
  res.json(await spellService.getSpellRelated(id));
});
