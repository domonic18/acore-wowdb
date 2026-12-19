import { positiveIdParamSchema, spellListQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';

import * as spellService from '../services/spell.service.js';

const spellIdSchema = positiveIdParamSchema('法术');

export const spellsRouter: IRouter = Router();

spellsRouter.get('/spells', async (req, res) => {
  const query = spellListQuerySchema.parse(req.query);
  res.json(await spellService.listSpells(query));
});

spellsRouter.get('/spells/:id', async (req, res) => {
  const id = spellIdSchema.parse(req.params.id);
  res.json(await spellService.getSpellDetail(id));
});

spellsRouter.get('/spells/:id/related', async (req, res) => {
  const id = spellIdSchema.parse(req.params.id);
  res.json(await spellService.getSpellRelated(id));
});
