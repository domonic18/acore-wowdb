import { mountListQuerySchema } from '@acore-wowdb/shared';
import { Router, type IRouter } from 'express';

import * as spellService from '../services/spell.service.js';

export const mountsRouter: IRouter = Router();

mountsRouter.get('/mounts', async (req, res) => {
  const query = mountListQuerySchema.parse(req.query);
  res.json(await spellService.listMounts(query));
});
